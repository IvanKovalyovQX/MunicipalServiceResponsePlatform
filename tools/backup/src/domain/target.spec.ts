import { expect, test } from 'vitest';
import { DATABASES, type Database } from './databases.ts';
import { describeRunning, findForeign, markerText, parseMarker, waitingQueue } from './target.ts';

const each = <T>(value: (name: Database) => T) =>
  Object.fromEntries(DATABASES.map((name) => [name, value(name)])) as Record<Database, T>;
const names = each((name) => `real_${name}`);
const empty = each(() => ({ isClosed: false, relations: 0 }));
const facts = { databases: empty, names, objects: [] };
const marker = { set: '20261227T101500Z', phase: 'RESTORING' } as const;
const none = new Set<string>();
const object = (key: string) => ({ bucket: 'files', key });

test('AC-02 D-02: only databases without relations and storage without objects are empty', () => {
  expect(findForeign(facts, null, none)).toBeNull();
  const media = { ...empty, media: { isClosed: false, relations: 1 } };
  expect(findForeign({ ...facts, databases: media }, null, none)).toBe('real_media');
  expect(findForeign({ ...facts, objects: [object('a')] }, null, none)).toBe('files');
});

test('AC-09 D-14: a marker makes closed databases and listed objects ours, and nothing else', () => {
  const closed = { ...empty, geo: { isClosed: true, relations: 0 }, media: null };
  expect(findForeign({ ...facts, databases: closed }, null, none)).toBe('real_geo');
  expect(findForeign({ ...facts, databases: closed }, marker, none)).toBeNull();
  // Somebody has opened and used it meanwhile.
  const used = { ...empty, geo: { isClosed: false, relations: 3 } };
  expect(findForeign({ ...facts, databases: used }, marker, none)).toBe('real_geo');
  const own = new Set(['files/a']);
  expect(findForeign({ ...facts, objects: [object('a')] }, marker, own)).toBeNull();
  expect(findForeign({ ...facts, objects: [object('a')] }, null, own)).toBe('files');
  expect(findForeign({ ...facts, objects: [object('a'), object('b')] }, marker, own)).toBe('files');
});

test('AC-09: the marker is read as it was written, and one of somebody else is not ours', () => {
  expect(parseMarker(markerText(marker))).toEqual(marker);
  expect(parseMarker(null)).toBe('EMPTY');
  for (const text of ['', 'my notes', 'msrp-restore {}', 'msrp-restore {"set":"x","phase":"y"}']) {
    expect(parseMarker(text), text).toBeNull();
  }
});

test('AC-02 D-15: every sign of a running platform is named; a stopped one gives none', () => {
  const stopped = { connections: [], queues: [], openPorts: [] };
  expect(describeRunning(stopped)).toBeNull();
  const queue = { name: 'media.events', messages: 0, consumers: 0 };
  expect(describeRunning({ ...stopped, queues: [queue] })).toBeNull();
  expect(
    describeRunning({
      connections: [{ database: 'geo', count: 2 }],
      queues: [{ ...queue, consumers: 1 }],
      openPorts: [3007],
    }),
  ).toBe('the platform is running (2 connections to geo, 1 consumers on media.events, port 3007)');
});

test('AC-02: a queue counts from its first message', () => {
  const queue = { name: 'media.events.dlq', messages: 0, consumers: 0 };
  expect(waitingQueue({ queues: [queue] })).toBeUndefined();
  expect(waitingQueue({ queues: [queue, { ...queue, messages: 1 }] })?.messages).toBe(1);
});
