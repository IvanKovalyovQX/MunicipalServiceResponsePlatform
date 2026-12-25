import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { Harness, resident } from './harness.ts';

let first: Harness;
let second: Harness;
beforeAll(async () => {
  first = await Harness.create();
  second = await Harness.create();
});
afterAll(async () => {
  await second.close();
  await first.close();
});

test('AC-25 DF-16: two installations on the same buckets leave each other alone', async () => {
  const one = await first.instance();
  // Its own database and broker space, but the buckets of the first.
  const other = await second.instance({ storage: first.settings.storage });
  const actor = resident();
  const needed = [
    await first.seed(actor),
    await first.seed(actor, { status: 'PROCESSING' }),
    await first.seed(actor, { status: 'UPLOADING' }),
  ];
  const attached = await first.seed(actor);
  await one.attach(actor, [attached], randomUUID());
  const unknown = '00000000-0000-4000-8000-000000000000';
  await first.put('upload', unknown, Buffer.from('x'));
  await first.put('result', unknown, Buffer.from('x'));
  await first.put('result', `${unknown}/1/file`, Buffer.from('x'));
  // Something of its own to delete shows that the sweep of the second one does work here.
  const gone = await second.seed(actor, { status: 'FAILED' });
  await first.put('upload', gone, Buffer.from('x'));

  const before = [await first.objects('upload'), await first.objects('result')];
  for (let round = 0; round < 30; round++) {
    await Promise.all(
      [one, other].map(async ({ service }) => {
        await service.upkeep.cleanUp();
        await service.upkeep.sweep();
      }),
    );
  }
  const [uploads = [], results = []] = before;
  expect(await first.objects('upload')).toEqual(uploads.filter((key) => key !== gone));
  expect(await first.objects('result')).toEqual(results);
  for (const id of needed) expect(await first.objectsOf(id)).not.toEqual([]);
});

test('AC-39 DF-14: what a crash or an outage left behind is deleted', async () => {
  const service = await first.instance();
  const actor = resident();
  const ready = await first.seed(actor);
  await first.put('result', `${ready}/2/file`, Buffer.from('of a lost attempt'));
  const failed = await first.seed(actor, { status: 'FAILED' });
  await first.put('result', `${failed}/3/preview`, Buffer.from('of a lost attempt'));
  const running = await first.seed(actor, { status: 'PROCESSING' });
  await first.put('result', `${running}/1/file`, Buffer.from('being written'));
  await service.service.upkeep.sweep();
  expect(await first.objects('result', ready)).toEqual([`${ready}/1/file`, `${ready}/1/preview`]);
  expect(await first.objects('result', failed)).toEqual([]);
  expect(await first.objects('result', running)).toEqual([`${running}/1/file`]);
});

test('AC-59 PRV-07: the owner of a removed file is forgotten when its place is free', async () => {
  const service = await first.instance();
  const actor = resident();
  const id = await first.seed(actor);
  await service.remove(actor, id);
  await service.service.upkeep.sweep();
  expect(await first.row(id)).toMatchObject({ owner_id: actor.accountId });
  await first.set(id, 'upload_expires_at', new Date(Date.now() - 1000));
  await service.service.upkeep.sweep();
  expect(await first.row(id)).toMatchObject({ owner_id: null });
});
