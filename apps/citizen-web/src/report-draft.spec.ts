import type { FilesPort } from '@msrp/ui/complaints';
import { beforeEach, expect, test } from 'vitest';
import { drafts } from './report-draft.ts';

const never = () => new Promise<never>(() => undefined);
const port: FilesPort = {
  ...{ createUpload: never, store: never, completeUpload: never, getMedia: never },
  deleteMedia: never,
};
const open = (owner = 'olena', object = 'house') => drafts.open(owner, object, 'city', port);
beforeEach(() => drafts.clear());

test('stage1-complaints AC-67 DF-25: the draft is back for the same resident and object', () => {
  const draft = open();
  draft.change({ description: 'A broken lamp' });
  expect(open()).toBe(draft);
  expect(open().current().description).toBe('A broken lamp');
});

test('AC-67 PRV-01: another resident or object never gets the draft', () => {
  const draft = open();
  draft.change({ description: 'A broken lamp' });
  const other = open('petro');
  expect(other.current().description).toBe('');
  expect(other.key).not.toBe(draft.key);
  expect(draft.current().description).toBe('');
  other.change({ description: 'A hole' });
  expect(open('petro', 'park').current().description).toBe('');
});

test('AC-66: only text and files are worth a question before leaving', () => {
  const draft = open();
  draft.change({ categoryId: 'roads' });
  expect(draft.isTouched()).toBe(false);
  draft.change({ description: ' ' });
  expect(draft.isTouched()).toBe(false);
  draft.change({ description: 'a' });
  expect(draft.isTouched()).toBe(true);
  draft.change({ description: '' });
  draft.files.add([{ file: new File(['a'], 'a.jpg'), kind: 'PHOTO' }]);
  expect(draft.isTouched()).toBe(true);
  drafts.clear();
  expect(draft.isTouched()).toBe(false);
  expect(drafts.find('house')).toBeNull();
});
