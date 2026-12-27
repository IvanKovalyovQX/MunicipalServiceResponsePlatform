import { expect, test } from 'vitest';
import { decideFolder, type FolderFacts } from './folder.ts';

const OWN: FolderFacts = {
  ...{ isDefault: false, exists: true, isDirectory: true, isInsideRepository: false },
  ...{
    containsRepository: false,
    isWritable: true,
    mode: 0o40700,
    isEmpty: false,
    hasMarker: true,
  },
};
const EMPTY = { hasMarker: false, isEmpty: true };

test.each([
  ['inside the repository', { isInsideRepository: true }, 'inside the repository'],
  ['the repository inside it', { containsRepository: true }, 'contains the repository'],
  ['configured and missing', { exists: false }, 'does not exist'],
  ['a file', { isDirectory: false }, 'not a folder'],
  ['not writable', { isWritable: false }, 'cannot be written to'],
  ['writable by the group', { mode: 0o40720 }, 'group or others'],
  ['writable by others', { mode: 0o40702 }, 'group or others'],
  ['not empty, without marker', { hasMarker: false }, 'not backups of this tool'],
])('AC-06 NFR-07: a folder is refused: %s', (_, over, reason) => {
  expect(decideFolder(OWN, 'create')).toEqual({ action: 'USE' });
  for (const command of ['create', 'check', 'prune'] as const) {
    const decision = decideFolder({ ...OWN, ...over }, command);
    expect(decision.action).toBe('REFUSE');
    expect(decision).toHaveProperty('reason', expect.stringContaining(reason));
  }
});

test('AC-06 P-1: only create makes only the default folder', () => {
  const missing = { ...OWN, ...EMPTY, exists: false, isDirectory: false, isDefault: true };
  expect(decideFolder(missing, 'create').action).toBe('MAKE');
  expect(decideFolder(missing, 'check').action).toBe('REFUSE');
  expect(decideFolder(missing, 'prune').action).toBe('REFUSE');
  expect(decideFolder({ ...missing, isDefault: false }, 'create').action).toBe('REFUSE');
});

test('AC-06 P-1: an empty folder is taken, a readable one stays allowed', () => {
  expect(decideFolder({ ...OWN, ...EMPTY }, 'create').action).toBe('MARK');
  expect(decideFolder({ ...OWN, mode: 0o40755 }, 'create').action).toBe('USE');
});
