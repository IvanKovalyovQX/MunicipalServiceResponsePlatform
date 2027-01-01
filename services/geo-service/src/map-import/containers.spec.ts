import { expect, test } from 'vitest';
import {
  commandTool,
  instanceOf,
  publicationTool,
  removeLeftovers,
  type RunDocker,
} from './containers.ts';

function docker(answer: (args: readonly string[]) => string = () => '') {
  const calls: { args: string[]; limitMs: number | undefined }[] = [];
  const run: RunDocker = (args, limitMs) => {
    calls.push({ args: [...args], limitMs });
    try {
      return Promise.resolve(answer(args));
    } catch (error) {
      return Promise.reject(error as Error);
    }
  };
  return { calls, run };
}
const options = { updateId: 'update-1', instance: 'here', uid: 501 };

test('stage3-map-publish AC-NFR-01 (arguments only) ADM-01 T-6: each container is named, limited and offline', async () => {
  const { calls, run } = docker(() => 'made');
  const tool = publicationTool(options, run);
  expect(await tool('/updates/1/tiles', ['tippecanoe', '-q'])).toBe('made');
  await tool('/updates/1/tiles', ['tippecanoe-decode']);
  const expected = (number: number, ...args: string[]) => [
    ...['run', '--rm', '--pull', 'never', '--network', 'none'],
    ...['--name', `msrp-map-update-1-${number}`, '--label', 'msrp.map=here'],
    ...['--memory', '4g', '--memory-swap', '4g', '--pids-limit', '256'],
    ...['--cap-drop', 'ALL', '--security-opt', 'no-new-privileges', '--user', '501'],
    ...['-v', '/updates/1/tiles:/data', 'msrp-tippecanoe', ...args],
  ];
  // Exactly these: one folder is mounted, and no variable is given.
  expect(calls).toEqual([
    { args: expected(1, 'tippecanoe', '-q'), limitMs: 600_000 },
    { args: expected(2, 'tippecanoe-decode'), limitMs: 600_000 },
  ]);

  const command = docker();
  await commandTool(command.run)('/cache/tiles', ['tippecanoe', '-q']);
  expect(command.calls).toEqual([
    {
      args: [
        ...['run', '--rm', '--network', 'none', '-v', '/cache/tiles:/data'],
        ...['msrp-tippecanoe', 'tippecanoe', '-q'],
      ],
      limitMs: undefined,
    },
  ]);
});

test('stage3-map-publish AC-NFR-01 (with a made-up Docker) ADM-01 G-6: a container that fails or is too slow is removed by its name', async () => {
  const { calls, run } = docker((args) => {
    throw new Error(args[0] === 'run' ? 'canary: too slow' : 'gone already');
  });
  await expect(publicationTool(options, run)('/updates/1/tiles', [])).rejects.toMatchObject({
    ...{ code: 'PUBLISH_UNAVAILABLE', message: 'PUBLISH_UNAVAILABLE' },
  });
  expect(calls[1]?.args).toEqual(['rm', '-f', 'msrp-map-update-1-1']);
});

test('stage3-map-publish AC-NFR-01 (with a made-up Docker) ADM-01 G-6: leftovers of this installation only are removed', async () => {
  const { calls, run } = docker((args) => (args[0] === 'ps' ? 'c1\nc2\n' : ''));
  await removeLeftovers('here', run);
  expect(calls.map(({ args }) => args)).toEqual([
    ['ps', '-aq', '--filter', 'label=msrp.map=here'],
    ['rm', '-f', 'c1', 'c2'],
  ]);
  const none = docker(() => '\n');
  await removeLeftovers('here', none.run);
  expect(none.calls).toHaveLength(1);

  expect(instanceOf('/a/updates')).toBe(instanceOf('/a/x/../updates'));
  expect(instanceOf('/a/updates')).not.toBe(instanceOf('/b/updates'));
  expect(instanceOf('/a/updates')).toMatch(/^[0-9a-f]{16}$/);
});
