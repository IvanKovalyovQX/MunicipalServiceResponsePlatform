import { describe, expect, test } from 'vitest';
import type { Complaint } from './complaint.ts';
import { DomainError } from './errors.ts';
import { at, complaint, EXECUTOR, NOW, PORTAL_ADMIN } from './fixtures.ts';
import { moderate, type ModerationRequest } from './moderation.ts';
import type { ComplaintFile } from './visibility.ts';

const file = (id: string, over: Partial<ComplaintFile> = {}): ComplaintFile => ({
  id,
  type: 'PHOTO',
  kind: 'REPORT',
  resolutionNo: null,
  status: 'READY',
  reason: null,
  isHidden: false,
  ...over,
});
const evidence = (id: string, over: Partial<ComplaintFile> = {}) =>
  file(id, { kind: 'EVIDENCE', resolutionNo: 1, ...over });

const FILES = [file('f1'), file('f2'), evidence('e1')];
const PROCESSING = [...FILES, file('f3', { status: 'PROCESSING' })];
const FAILED = [...FILES, file('x', { status: 'FAILED' })];
const show = (...ids: string[]) => ids.map((id) => ({ id, hidden: false }));
const hide = (...ids: string[]) => ids.map((id) => ({ id, hidden: true }));
const SHOW_ALL: ModerationRequest = { moderationVersion: 0, text: 'SHOW', files: show('f1', 'f2') };

const waiting = complaint('CLOSED');
const decided = complaint('CLOSED', { moderationStatus: 'APPROVED', moderationVersion: 1 });
const later = (request: Omit<ModerationRequest, 'moderationVersion'>) => ({
  ...{ moderationVersion: 1, ...request },
});

const run = (
  from: Complaint,
  request: ModerationRequest,
  files: readonly ComplaintFile[] = FILES,
) => moderate(from, files, request, { actor: PORTAL_ADMIN, clock: at(NOW) });

function refusal(from: Complaint, request: ModerationRequest, files = FILES) {
  try {
    run(from, request, files);
  } catch (error) {
    if (error instanceof DomainError) return [error.code, error.field, error.reason];
    throw error;
  }
  return null;
}

describe('stage1-moderation: a decision', () => {
  test('AC-04, AC-12, AC-14 PRV-04, LIF-10: changes only the moderation, and is logged', () => {
    const decision = run(waiting, SHOW_ALL);
    expect(decision?.complaint).toEqual({
      ...waiting,
      ...{ moderationStatus: 'APPROVED', moderationVersion: 1 },
    });
    expect(decision?.files).toEqual(show('f1', 'f2'));
    expect(decision?.log).toEqual({
      complaintId: waiting.id,
      actor: { type: 'STAFF', id: PORTAL_ADMIN.id },
      action: 'moderate',
      ...{ fromStatus: 'CLOSED', toStatus: 'CLOSED', createdAt: NOW },
      payload: {
        moderationVersion: 1,
        request: { text: 'SHOW', files: show('f1', 'f2') },
        changes: [
          { target: 'TEXT', from: 'NOT_DECIDED', to: 'SHOWN' },
          { target: 'FILE', fileId: 'f1', from: 'NOT_DECIDED', to: 'SHOWN' },
          { target: 'FILE', fileId: 'f2', from: 'NOT_DECIDED', to: 'SHOWN' },
        ],
        comment: null,
      },
    });
  });

  test('AC-14 C-5: the entry has no `version`, by which repeats of staff actions are found', () => {
    expect(Object.keys(run(waiting, SHOW_ALL)?.log.payload ?? {})).not.toContain('version');
  });

  test('AC-10 MT-3: a later decision names only what changes', () => {
    const decision = run(decided, later({ files: hide('f1') }));
    expect(decision?.complaint).toMatchObject({
      ...{ moderationStatus: 'APPROVED', moderationVersion: 2 },
    });
    expect(decision?.log.payload.changes).toEqual([
      { target: 'FILE', fileId: 'f1', from: 'SHOWN', to: 'HIDDEN' },
    ]);
    const hidden = run(decided, later({ text: 'HIDE' }))?.complaint;
    expect(hidden?.moderationStatus).toBe('TEXT_HIDDEN');
  });

  test('AC-13 W-01: the present values change nothing', () => {
    expect(run(decided, later({ text: 'SHOW', files: show('f1', 'e1') }))).toBeNull();
  });

  test('AC-07: evidence alone can be decided at any time, and the rest goes on waiting', () => {
    const request = { moderationVersion: 0, files: hide('e1'), comment: ' A face ' };
    const decision = run(waiting, request, PROCESSING);
    expect(decision?.complaint).toMatchObject({
      ...{ moderationStatus: 'PENDING', moderationVersion: 1 },
    });
    expect(decision?.log.payload).toMatchObject({
      changes: [{ target: 'EVIDENCE', fileId: 'e1', from: 'SHOWN', to: 'HIDDEN' }],
      comment: 'A face',
    });
  });

  test.each(['OPEN', 'IN_PROGRESS', 'CLOSED'] as const)('AC-10: is possible in %s', (status) => {
    expect(run(complaint(status), SHOW_ALL)?.complaint.status).toBe(status);
  });

  test('AC-08: a failed file is not needed', () => {
    expect(run(waiting, SHOW_ALL, FAILED)).not.toBeNull();
    const only = [file('x', { status: 'FAILED' })];
    const text: ModerationRequest = { moderationVersion: 0, text: 'SHOW' };
    expect(run(waiting, text, only)?.complaint.moderationStatus).toBe('APPROVED');
  });
});

describe('stage1-moderation: refusals', () => {
  const rejected = complaint('REJECTED');
  const comment = 'A face';

  test.each<[string, Complaint, ModerationRequest, ComplaintFile[], unknown[]]>([
    [
      'AC-13: an old version comes before the status',
      rejected,
      later({ text: 'SHOW' }),
      FILES,
      ['VERSION_CONFLICT', undefined, 'INVALID'],
    ],
    [
      'AC-10: a rejected complaint',
      rejected,
      SHOW_ALL,
      FILES,
      ['INVALID_TRANSITION', undefined, 'INVALID'],
    ],
    [
      'AC-07: the text while a file is processing, before anything else',
      waiting,
      { ...SHOW_ALL, files: show('unknown') },
      PROCESSING,
      ['FILE_PROCESSING', 'files', 'INVALID'],
    ],
    [
      'AC-07: only a file of the resident while another is processing',
      waiting,
      { moderationVersion: 0, files: show('f1') },
      PROCESSING,
      ['FILE_PROCESSING', 'files', 'INVALID'],
    ],
    [
      'AC-06: only the text',
      waiting,
      { moderationVersion: 0, text: 'SHOW' },
      FILES,
      ['VALIDATION_FAILED', 'files', 'REQUIRED'],
    ],
    [
      'AC-06: files without the text',
      waiting,
      { moderationVersion: 0, files: show('f1', 'f2') },
      FILES,
      ['VALIDATION_FAILED', 'text', 'REQUIRED'],
    ],
    [
      'AC-06: without one of the files',
      waiting,
      { ...SHOW_ALL, files: show('f1') },
      FILES,
      ['VALIDATION_FAILED', 'files', 'REQUIRED'],
    ],
    [
      'AC-06: an unknown file',
      waiting,
      { ...SHOW_ALL, files: show('f1', 'f2', 'unknown') },
      FILES,
      ['VALIDATION_FAILED', 'files[2]', 'INVALID'],
    ],
    [
      'AC-06: a file twice',
      waiting,
      { ...SHOW_ALL, files: [...show('f1', 'f2'), ...hide('f1')] },
      FILES,
      ['VALIDATION_FAILED', 'files[2]', 'INVALID'],
    ],
    [
      'AC-08: a failed file',
      waiting,
      { ...SHOW_ALL, files: show('f1', 'f2', 'x') },
      FAILED,
      ['VALIDATION_FAILED', 'files[2]', 'INVALID'],
    ],
    [
      'AC-11 D-13: hidden evidence without a comment',
      decided,
      later({ files: hide('e1') }),
      FILES,
      ['VALIDATION_FAILED', 'comment', 'REQUIRED'],
    ],
    [
      'AC-11: hidden evidence with a comment that is too long',
      decided,
      later({ files: hide('e1'), comment: 'x'.repeat(1001) }),
      FILES,
      ['VALIDATION_FAILED', 'comment', 'TOO_LONG'],
    ],
    [
      'AC-11 W-02: a comment on a hidden file of the resident',
      decided,
      later({ files: hide('f1'), comment }),
      FILES,
      ['VALIDATION_FAILED', 'comment', 'INVALID'],
    ],
    [
      'AC-11 R-2: a comment on evidence that is shown again',
      decided,
      later({ files: show('e1'), comment }),
      [evidence('e1', { isHidden: true })],
      ['VALIDATION_FAILED', 'comment', 'INVALID'],
    ],
    [
      'AC-11 W-02: a comment on evidence that is hidden already',
      decided,
      later({ files: hide('e1'), comment }),
      [evidence('e1', { isHidden: true })],
      ['VALIDATION_FAILED', 'comment', 'INVALID'],
    ],
  ])('%s', (_name, from, request, files, expected) => {
    expect(refusal(from, request, files)).toEqual(expected);
  });

  test('AC-01 ROLE-02: only a portal admin decides', () => {
    const actor = EXECUTOR;
    expect(() => moderate(waiting, FILES, SHOW_ALL, { actor, clock: at(NOW) })).toThrow(
      'FORBIDDEN',
    );
  });
});
