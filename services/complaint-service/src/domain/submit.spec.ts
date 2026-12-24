import { expect, test } from 'vitest';
import type { MediaFile } from './complaint.ts';
import { at, file, NOW, SETTINGS } from './fixtures.ts';
import { submitComplaint, type Submission } from './submit.ts';

const photo = file({ ownerId: 'author', status: 'PROCESSING' });
const video: MediaFile = { ...photo, type: 'VIDEO' };
const submit = (over: Partial<Submission> = {}, settings = SETTINGS) =>
  submitComplaint(
    {
      id: 'complaint',
      authorId: 'author',
      cityId: 'city',
      districtId: 'district',
      objectId: 'object',
      category: { id: 'category', isEnabled: true },
      unitId: 'unit',
      description: 'The street light is broken',
      media: [photo],
      submittedToday: 0,
      ...over,
    },
    settings,
    at(NOW),
  );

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
  const category = { id: 'category', isEnabled: false };
  expect(() => submit({ category })).toThrow('CATEGORY_DISABLED');
});
