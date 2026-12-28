import { existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { makeCertificate } from './certificate.ts';
import { run } from './machine.ts';
import { removeSystem } from './remove.ts';
import { FakeMachine, newFolder, othersOf, withSystem } from './stand-ins.ts';
import { publicCertificate, REPOSITORY, titleOf } from './system.ts';

const SELF = 1;

test('AC-04: everything of the system goes, everything else stays, and a second time is as good', async () => {
  const { machine, folder } = withSystem();
  const others = othersOf(machine);
  expect(others).toEqual({
    containers: ['msrp-bktest-tryx-pg', 'msrp-postgres-1'],
    volumes: ['msrp-bktest-tryx_postgres', 'msrp_postgres'],
    programs: [900, 901, 902],
  });
  expect(await removeSystem(machine, folder, SELF)).toEqual({ isClean: true, left: [] });
  expect(othersOf(machine)).toEqual(others);
  expect(machine.containers.size + machine.volumes.size + machine.running.size).toBe(7);
  expect(existsSync(folder)).toBe(false);
  expect(await removeSystem(machine, folder, SELF)).toEqual({ isClean: true, left: [] });
});

test('AC-04 c: without any file the rest is found by its names', async () => {
  const { machine } = withSystem();
  const folder = join(newFolder(), 'gone');
  machine.running.set(103, titleOf('seeding', folder));
  expect(await removeSystem(machine, folder, SELF)).toEqual({ isClean: true, left: [] });
  expect(machine.running.has(103)).toBe(false);
  expect(machine.containers.size).toBe(2);
});

const LEFT: [string, (machine: FakeMachine, folder: string) => void, string][] = [
  ['a program', ({ stubborn }) => stubborn.add(102), 'the program geo is left, process 102'],
  ['a port', ({ ports }) => ports.add(50_002), 'port 50002 is still in use'],
  [
    'a container',
    ({ stubborn }) => stubborn.add('msrp-bktest-try-redis'),
    'the container msrp-bktest-try-redis is left',
  ],
  [
    'a container that this tool does not know',
    ({ containers }) => containers.set('msrp-bktest-try-probe', { isRunning: false }),
    'the container msrp-bktest-try-probe is left',
  ],
  [
    'a volume',
    ({ stubborn }) => stubborn.add('msrp-bktest-try_minio'),
    'the volume msrp-bktest-try_minio is left',
  ],
  [
    'a container of the media tools',
    ({ containers, stubborn }, folder) => {
      const mount = `${folder}/tmp/x\n`;
      containers.set('tool', { isRunning: true, image: 'msrp-media-tools', mount });
      stubborn.add('tool');
    },
    'a container of the map or media tools is left: tool',
  ],
];
test.each(LEFT)('AC-04: %s that stays is named', async (_, arrange, text) => {
  const { machine, folder } = withSystem();
  const others = othersOf(machine);
  arrange(machine, folder);
  const { isClean, left } = await removeSystem(machine, folder, SELF);
  expect({ isClean, left }).toEqual({ isClean: false, left: [text] });
  expect(othersOf(machine)).toEqual(others);
});

test('AC-04: a container of the media tools goes only when it uses our folder', async () => {
  const { machine, folder } = withSystem();
  const image = 'msrp-media-tools';
  machine.containers.set('ours', { isRunning: true, image, mount: `${folder}/tmp/x\n` });
  machine.containers.set('theirs', { isRunning: true, image, mount: '/private/tmp/y\n' });
  expect((await removeSystem(machine, folder, SELF)).isClean).toBe(true);
  expect(machine.containers.has('ours')).toBe(false);
  expect(machine.containers.has('theirs')).toBe(true);
});

const importTool = {
  ...{ isRunning: true, image: 'msrp-tippecanoe' },
  mount: `${join(REPOSITORY, '.cache/osm/tiles-7c0e')}\n`,
};
test('AC-04 AC-05 c: a map tool that outlives its import is waited for, not removed', async () => {
  const { machine, folder } = withSystem();
  machine.containers.set('map', importTool);
  let waits = 0;
  machine.pause = () => {
    if (++waits === 3) machine.containers.delete('map');
    return Promise.resolve();
  };
  expect(await removeSystem(machine, folder, SELF)).toEqual({ isClean: true, left: [] });
  expect(waits).toBe(3);
  expect(machine.changes.filter((it) => it.endsWith(' map'))).toEqual([]);
});

test('AC-04 AC-05 c: a map tool that does not end is named, and stays', async () => {
  const { machine, folder } = withSystem();
  machine.containers.set('map', importTool);
  const { isClean, left } = await removeSystem(machine, folder, SELF);
  expect(isClean).toBe(false);
  expect(left).toEqual([expect.stringMatching(/map import is still at work.*container map$/)]);
  expect(machine.containers.has('map')).toBe(true);
});

test('AC-04 b: with a trusted certificate the rest goes, and the commands are shown', async () => {
  const { machine, folder } = withSystem();
  const { name } = makeCertificate(join(folder, 'certificate'));
  machine.names = [name];
  const { isClean, left } = await removeSystem(machine, folder, SELF);
  expect(isClean).toBe(false);
  expect(left).toHaveLength(1);
  expect(left[0]).toContain(`security delete-certificate -c "${name}"`);
  expect(machine.running.size).toBe(3);
  expect(existsSync(publicCertificate(folder))).toBe(true);
  expect(existsSync(join(folder, 'certificate/server-key.pem'))).toBe(false);
  expect(existsSync(join(folder, 'system.json'))).toBe(false);
  machine.names = [];
  expect(await removeSystem(machine, folder, SELF)).toEqual({ isClean: true, left: [] });
  expect(existsSync(folder)).toBe(false);
});

test('AC-04: a certificate of an earlier system is named, and keeps no file of this one', async () => {
  const { machine, folder } = withSystem();
  machine.names = ['MSRP try ffffffff'];
  const { isClean, left } = await removeSystem(machine, folder, SELF);
  expect(isClean).toBe(false);
  expect(left).toEqual([expect.stringContaining('MSRP try ffffffff')]);
  expect(existsSync(folder)).toBe(false);
});

test('AC-04 d: without Docker it is not clean, and a later call finds the containers', async () => {
  const { machine, folder } = withSystem();
  machine.dockerFails = 'docker did not answer';
  const { isClean, left } = await removeSystem(machine, folder, SELF);
  expect(isClean).toBe(false);
  expect(left.join()).toContain('Docker does not answer');
  expect(machine.containers.has('msrp-bktest-try-pg')).toBe(true);
  machine.dockerFails = undefined;
  expect((await removeSystem(machine, folder, SELF)).isClean).toBe(true);
  expect(machine.containers.has('msrp-bktest-try-pg')).toBe(false);
});

test('AC-04 d: a program that never answers is given up', async () => {
  const script = "require('child_process').spawn('sleep',['5'],{stdio:'inherit'})";
  await expect(run(process.execPath, ['-e', script], 300)).rejects.toThrow('did not answer');
});

test('AC-04: a start that is under way is asked to remove its own things', async () => {
  const { machine, folder } = withSystem();
  machine.running.set(100, titleOf('start', folder));
  machine.kill = (pid, signal) => {
    machine.changes.push(`${signal} ${pid}`);
    for (const it of [100, 101, 102]) machine.running.delete(it);
  };
  expect((await removeSystem(machine, folder, SELF)).isClean).toBe(true);
  expect(machine.changes[0]).toBe('SIGTERM 100');
  expect(machine.changes.filter((it) => it.startsWith('SIG'))).toHaveLength(1);
});

test('notes that cannot be read do not stop the removal', async () => {
  const { machine, folder } = withSystem();
  writeFileSync(join(folder, 'system.json'), '{');
  const { left } = await removeSystem(machine, folder, SELF);
  expect(left).toEqual([expect.stringContaining('its ports were not checked')]);
  expect(existsSync(folder)).toBe(false);
});
