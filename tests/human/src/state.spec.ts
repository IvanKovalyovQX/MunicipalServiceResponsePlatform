import { join } from 'node:path';
import { expect, test } from 'vitest';
import { FakeMachine, newFolder, NOTES, withSystem } from './stand-ins.ts';
import { stateOf, type Ask } from './state.ts';
import { titleOf } from './system.ts';

const FILE = 'https://localhost:50004/files/1?a=1\\u0026b=2';
const answers = (address: string): string => {
  if (address.endsWith('/api/v1/cities')) {
    return JSON.stringify({ items: [{ id: 'city', tilesUrl: 'https://localhost:50004/tiles' }] });
  }
  return address.includes('/complaints/') ? `{"files":[{"url":"${FILE}"}]}` : '<script>';
};
const well: Ask = (address) => Promise.resolve({ status: 200, text: answers(address) });

test('AC-01: with every part there it runs, and nothing was changed', async () => {
  const { machine, folder } = withSystem();
  const asked: string[] = [];
  const state = await stateOf(machine, folder, (address) => (asked.push(address), well(address)));
  expect(state).toEqual({ verdict: 'RUNNING', broken: [], warnings: [WARNING], notes: NOTES });
  expect(asked).toContain('https://localhost:50004/files/1?a=1&b=2');
  expect(machine.changes).toEqual([]);
});
// The container of a neighbour runs beside it.
const WARNING = 'a test run is going on, which makes this slow';

test.each([
  ['the service geo', ':50011/'],
  ['the service gateway', ':50012/'],
  ['the resident application', ':50001/'],
  ['the staff portal', ':50002/'],
  ['the admin panel', ':50003/'],
  ['the Google stand-in', ':50005/'],
  ['the test mailbox', ':50020/'],
  ['the map tiles', ':50004/tiles'],
  ['a signed file link', ':50004/files'],
])('AC-05 b: %s that is silent is named', async (name, part) => {
  const { machine, folder } = withSystem();
  const { verdict, broken } = await stateOf(machine, folder, (address) => {
    const isPart = part.endsWith('/')
      ? address.endsWith(part) ||
        address.includes(`${part}health`) ||
        address.includes(`${part}ready`) ||
        address.includes(`${part}.well`)
      : address.includes(part);
    return isPart ? Promise.reject(new Error('no answer')) : well(address);
  });
  expect({ verdict, broken }).toEqual({ verdict: 'BROKEN', broken: [`${name} does not answer`] });
});

test('AC-05 b: an answer with an error is not enough', async () => {
  const { machine, folder } = withSystem();
  const { broken } = await stateOf(machine, folder, async (address) =>
    address.includes('/files/') ? { status: 403, text: '' } : well(address),
  );
  expect(broken).toEqual(['a signed file link does not answer']);
});

test('AC-05 b: a stopped container is named', async () => {
  const { machine, folder } = withSystem();
  machine.containers.set('msrp-bktest-try-redis', { isRunning: false });
  const { verdict, broken } = await stateOf(machine, folder, well);
  expect({ verdict, broken }).toEqual({
    verdict: 'BROKEN',
    broken: ['the container msrp-bktest-try-redis does not run'],
  });
});

test('without anything it is not there, and with leftovers or without Docker it is broken', async () => {
  const machine = new FakeMachine();
  const folder = join(newFolder(), 'gone');
  expect((await stateOf(machine, folder, well)).verdict).toBe('NOT THERE');
  machine.running.set(5, titleOf('seeding', folder));
  expect((await stateOf(machine, folder, well)).verdict).toBe('BROKEN');
  machine.running.clear();
  machine.dockerFails = 'no answer';
  const { verdict, broken } = await stateOf(machine, folder, well);
  expect({ verdict, broken }).toEqual({ verdict: 'BROKEN', broken: ['Docker does not answer'] });
});

test('a test run beside it is a warning', async () => {
  const { machine, folder } = withSystem();
  machine.containers.delete('msrp-bktest-tryx-pg');
  expect((await stateOf(machine, folder, well)).warnings).toEqual([]);
  machine.ports.add(5373);
  expect((await stateOf(machine, folder, well)).warnings).toEqual([WARNING]);
});
