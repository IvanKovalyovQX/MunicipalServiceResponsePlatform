import { expect, test } from 'vitest';
import type { MediaFile } from './complaint.ts';
import { at, file, NOW, ROAD, SETTINGS, SNAPSHOT } from './fixtures.ts';
import { descriptionProblem, submitComplaint, type Submission } from './submit.ts';

const photo = file({ ownerId: 'author', status: 'PROCESSING' });
const video: MediaFile = { ...photo, type: 'VIDEO' };
const change = (over: Partial<Submission> = {}, settings = SETTINGS) =>
  submitComplaint(
    {
      id: 'complaint',
      number: 100_001,
      authorId: 'author',
      city: { id: 'city', timezone: 'Europe/Kyiv' },
      districtId: 'district',
      object: { id: 'object', snapshot: SNAPSHOT },
      category: { id: 'category', name: ROAD, isEnabled: true },
      unitId: 'unit',
      description: 'The street light is broken',
      media: [photo],
      submittedToday: 0,
      ...over,
    },
    settings,
    at(NOW),
  );
const submit = (...args: Parameters<typeof change>) => change(...args).complaint;

test('LIF-01, SLA-01: a new complaint is open, routed and due in 14 days', () => {
  expect(submit()).toMatchObject({
    status: 'OPEN',
    unitId: 'unit',
    assigneeId: null,
    isPriority: false,
    dueAt: new Date('2027-01-07T12:00:00Z'),
  });
});

test('LIF-02: a complaint without a route is accepted', () => {
  expect(submit({ unitId: null })).toMatchObject({ status: 'OPEN', unitId: null });
});

test('SLA-05: the deadline comes from settings', () => {
  const { dueAt } = submit({}, { ...SETTINGS, resolutionHours: 24 });
  expect(dueAt).toEqual(new Date('2026-12-25T12:00:00Z'));
});

test.each([10, 2000])('CMP-02: accepts a description of %i characters', (length) => {
  expect(submit({ description: '💡'.repeat(length) }).status).toBe('OPEN');
});
test.each([9, 2001])('CMP-02: refuses a description of %i characters', (length) => {
  const description = ` ${'a'.repeat(length)} `;
  expect(() => submit({ description })).toThrow('VALIDATION_FAILED');
});

test('CMP-02: requires a photo or video', () => {
  expect(() => submit({ media: [] })).toThrow('VALIDATION_FAILED');
});
test.each([
  { photos: 1, videos: 0 },
  { photos: 0, videos: 1 },
  { photos: 5, videos: 1 },
])('CMP-03: accepts $photos photos and $videos videos', ({ photos, videos }) => {
  const media = [...Array<MediaFile>(photos).fill(photo), ...Array<MediaFile>(videos).fill(video)];
  expect(submit({ media }).status).toBe('OPEN');
});
test.each([
  { photos: 6, videos: 0 },
  { photos: 0, videos: 2 },
])('CMP-03: refuses $photos photos and $videos videos', ({ photos, videos }) => {
  const media = [...Array<MediaFile>(photos).fill(photo), ...Array<MediaFile>(videos).fill(video)];
  expect(() => submit({ media })).toThrow('MEDIA_LIMIT_EXCEEDED');
});

test("refuses another person's file", () => {
  expect(() => submit({ media: [{ ...photo, ownerId: 'other' }] })).toThrow('FORBIDDEN');
});

test('CMP-10: the 10th complaint of the day is accepted and the 11th is refused', () => {
  expect(submit({ submittedToday: 9 }).status).toBe('OPEN');
  expect(() => submit({ submittedToday: 10 })).toThrow('DAILY_LIMIT_REACHED');
});

test('ADM-07: a disabled category is refused', () => {
  const category = { id: 'category', name: ROAD, isEnabled: false };
  expect(() => submit({ category })).toThrow('CATEGORY_DISABLED');
});

test('AC-01 LIF-10: the log entry names no resident and holds IDs only', () => {
  expect(change({ media: [photo, video] }).log).toEqual({
    complaintId: 'complaint',
    actor: { type: 'RESIDENT' },
    action: 'submit',
    fromStatus: null,
    toStatus: 'OPEN',
    payload: {
      categoryId: 'category',
      districtId: 'district',
      unitId: 'unit',
      mediaIds: ['media', 'media'],
    },
    createdAt: NOW,
  });
});

test('DF-21: names and the time zone are copied into the complaint', () => {
  expect(submit({ description: '  The street light is broken \n' })).toMatchObject({
    number: 100_001,
    description: 'The street light is broken',
    moderationStatus: 'PENDING',
    cityTimezone: 'Europe/Kyiv',
    objectSnapshot: SNAPSHOT,
    categoryName: ROAD,
    closingComment: null,
    rejection: null,
    version: 1,
  });
});

test.each(['UPLOADING', 'FAILED'] as const)('AC-05 D-02: refuses a file that is %s', (status) => {
  expect(() => submit({ media: [photo, { ...photo, status }] })).toThrow('FILE_NOT_ACCEPTED');
});
test('AC-04 D-02: accepts files that are ready or still processed', () => {
  expect(submit({ media: [photo, { ...photo, status: 'READY' }] }).status).toBe('OPEN');
});

test.each([
  [' '.repeat(50), 'TOO_SHORT'],
  ['a'.repeat(9), 'TOO_SHORT'],
  [` ${'a'.repeat(9)} `, 'TOO_SHORT'],
  ['a'.repeat(10), null],
  ['💡'.repeat(2000), null],
  ['a'.repeat(2001), 'TOO_LONG'],
  ['a zero \0 character', 'INVALID'],
  ['half a \ud800 character', 'INVALID'],
])('AC-02 CMP-02: the problem with %j is %s', (text, problem) => {
  expect(descriptionProblem(text)).toBe(problem);
});
