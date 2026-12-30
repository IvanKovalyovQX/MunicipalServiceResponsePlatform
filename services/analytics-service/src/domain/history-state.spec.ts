import { expect, test } from 'vitest';
import { historyState } from './history-state.ts';

const at = new Date('2026-03-30T12:00:00Z');

test('stage2-city-statistics AC-07 D-1 (rule only): preparing, incomplete, complete', () => {
  // (a) After an installation, a restore, or while the facts are built again.
  expect(historyState({ lastReadAt: null, completedAt: null }, false)).toBe('PREPARING');
  expect(historyState({ lastReadAt: null, completedAt: null }, true)).toBe('PREPARING');
  // (b) The reading refused an event.
  expect(historyState({ lastReadAt: at, completedAt: null }, false)).toBe('INCOMPLETE');
  // (c), (d) Refused after a complete reading, by the queue or by the reading of a later start.
  expect(historyState({ lastReadAt: at, completedAt: at }, true)).toBe('INCOMPLETE');
  expect(historyState({ lastReadAt: at, completedAt: at }, false)).toBe('COMPLETE');
});
