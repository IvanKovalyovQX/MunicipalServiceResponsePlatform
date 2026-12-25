import { randomUUID } from 'node:crypto';
import { readdirSync } from 'node:fs';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { Discard } from '../../src/application/discard.ts';
import { Jobs } from '../../src/application/jobs.ts';
import { removeFolder } from '../../src/application/work-folder.ts';
import { photo, video } from './files.ts';
import { Harness, resident, type Instance } from './harness.ts';
import { docker } from './own-scanner.ts';

let h: Harness;
let service: Instance;
beforeAll(async () => {
  h = await Harness.create();
  service = await h.instance();
});
afterAll(() => h.close());

interface Inspected {
  readonly Config: { readonly User: string; readonly Env: string[]; readonly Image: string };
  readonly HostConfig: Readonly<Record<string, unknown>>;
  readonly Mounts: { Source: string; Destination: string; RW: boolean }[];
  readonly NetworkSettings: { readonly Networks: object };
}
const containers = async () => {
  const label = `label=msrp.media.job=${service.settings.port}`;
  return (await docker('ps', '-aq', '--filter', label)).split('\n').filter(Boolean);
};

test('AC-35 D-04: a decoder has nothing worth taking and no way out', async () => {
  const actor = resident();
  const long = await video({ name: 'long.mp4', width: 1920, height: 1080, seconds: 20, rate: 30 });
  const id = await service.upload(actor, 'VIDEO', long);
  const work = service.work('VIDEO');
  await vi.waitUntil(async () => (await containers()).length > 0, { timeout: 30_000 });
  const running = await containers();
  expect(running).toHaveLength(1);
  const [it] = JSON.parse(await docker('inspect', ...running)) as Inspected[];
  expect(it?.HostConfig).toMatchObject({
    ...{ NetworkMode: 'none', ReadonlyRootfs: true, CapDrop: ['ALL'], Privileged: false },
    ...{ SecurityOpt: ['no-new-privileges'], Memory: 2 * 1024 ** 3, MemorySwap: 2 * 1024 ** 3 },
    PidsLimit: 256,
  });
  expect(it?.HostConfig.CapAdd ?? []).toEqual([]);
  expect(Number(it?.HostConfig.NanoCpus)).toBeGreaterThan(0);
  expect(Object.keys(it?.NetworkSettings.Networks ?? {})).toEqual(['none']);
  expect(it?.Config.User).toMatch(/^[1-9]\d*:[1-9]\d*$/);

  const { workFolder } = service.service;
  const [job = ''] = readdirSync(workFolder);
  const mounts = it?.Mounts.filter(({ Source }) => Source !== '') ?? [];
  expect(
    mounts
      .map(({ Destination, RW, Source }) => [
        Destination,
        RW,
        Source.endsWith(`/${job}${Destination}`),
      ])
      .sort(),
  ).toEqual([
    ['/in', false, true],
    ['/out', true, true],
  ]);
  const secrets = Object.entries(process.env).filter(([name]) =>
    /TOKEN|PASSWORD|KEY|URL/.test(name),
  );
  expect(secrets.length).toBeGreaterThan(5);
  const environment = it?.Config.Env.join('\n') ?? '';
  for (const [, value] of secrets)
    if (value && value.length > 8) expect(environment).not.toContain(value);

  await work;
  expect((await service.get(actor, id)).body.status).toBe('READY');
  expect(await containers()).toEqual([]);
  expect(readdirSync(workFolder)).toEqual([]);
});

test('AC-39: at start only the own leftovers are removed', async () => {
  const image = service.settings.toolsImage;
  const start = (instance: string) =>
    docker(
      ...['run', '-d', '--rm', '--network', 'none', '--label', `msrp.media.job=${instance}`],
      ...['--name', `msrp-test-${randomUUID()}`, image, 'sleep', '60'],
    );
  const own = await start(String(service.settings.port));
  const other = await start('another-instance');
  try {
    await service.service.tools.removeLeftovers();
    const left = await docker('ps', '-q', '--no-trunc');
    expect(left).not.toContain(own);
    expect(left).toContain(other);
  } finally {
    await docker('rm', '-f', other);
  }
});

test('AC-35 D-04: a link that a decoder leaves never leads to a file of the host', async () => {
  const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  const { store, storage, tools, workFolder } = service.service;
  const secret = join(workFolder, 'secret-of-the-host');
  await writeFile(secret, 'secret');
  const jobs = new Jobs({
    ...{ store, storage, workFolder, clock: h.clock, leaseSeconds: 60, retrySeconds: 0 },
    discard: new Discard(storage),
    scanner: { scan: () => Promise.resolve('CLEAN') },
    processor: {
      async process(kind, folder, signal) {
        // What a decoder that was taken over could do, from inside the real container.
        await tools.use(kind, folder, signal, async (run) => {
          await run('cp', '/in/file', '/out/file.jpg');
          await run('ln', '-s', secret, '/out/preview.jpg');
        });
        const out = join(folder, 'out');
        const [file, preview] = [join(out, 'file.jpg'), join(out, 'preview.jpg')];
        return { file, preview, contentType: 'image/jpeg' };
      },
    },
  });
  const actor = resident();
  const id = await service.upload(actor, 'PHOTO', await photo('jpg', 64, 48));
  while (await jobs.processNext('PHOTO'));
  expect((await service.get(actor, id)).body).toMatchObject({
    ...{ status: 'FAILED', reason: 'PROCESSING_FAILED' },
  });
  expect(await h.objectsOf(id)).toEqual([]);
  expect(errors.mock.calls.join()).not.toContain('secret');
  await rm(secret);
  vi.restoreAllMocks();
});

test('AC-35 D-04: a decoder that fills the disk is stopped, and its folders are removed', async () => {
  const { tools, workFolder } = service.service;
  const folder = join(workFolder, randomUUID());
  await mkdir(join(folder, 'in'), { recursive: true });
  await mkdir(join(folder, 'out'));
  const { signal } = new AbortController();
  const startedAt = Date.now();
  const flood = tools.use('VIDEO', folder, signal, (run) =>
    run(
      ...(['sh', '-c'] as const),
      'mkdir -p /out/a/b && touch /out/a/b/c && chmod 0 /out/a/b /out/a && sleep 60',
    ),
  );
  await expect(flood).rejects.toThrow('over its limit');
  expect(Date.now() - startedAt).toBeLessThan(20_000);
  expect(await containers()).toEqual([]);
  await removeFolder(folder);
  expect(readdirSync(workFolder)).toEqual([]);
});
