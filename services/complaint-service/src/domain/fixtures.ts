import type { Actor, Complaint, ComplaintStatus, MediaFile } from './complaint.ts';
import { addHours, type Clock, type ComplaintSettings } from './settings.ts';

/** Test data. Values follow the initial settings in REQUIREMENTS.md. */
export const NOW = new Date('2026-12-24T12:00:00Z');
export const at = (date: Date): Clock => ({ now: () => date });
export const seconds = (date: Date, count: number) => new Date(date.getTime() + count * 1000);

export const SETTINGS: ComplaintSettings = {
  resolutionHours: 14 * 24,
  reopenWindowHours: 7 * 24,
  complaintsPerDay: 10,
  maxPhotos: 5,
  maxVideos: 1,
  rejectionReasons: ['SPAM', 'NOT_MUNICIPAL', 'DUPLICATE', 'INSUFFICIENT_INFORMATION'],
};
export const AUTHOR: Actor = { type: 'RESIDENT', id: 'author' };
export const EXECUTOR: Actor = { type: 'STAFF', id: 'executor' };

export const file = (over: Partial<MediaFile> = {}): MediaFile => ({
  id: 'media',
  ownerId: 'executor',
  type: 'PHOTO',
  status: 'READY',
  ...over,
});

export const complaint = (status: ComplaintStatus, over: Partial<Complaint> = {}): Complaint => ({
  id: 'complaint',
  authorId: 'author',
  cityId: 'city',
  districtId: 'district',
  objectId: 'object',
  categoryId: 'category',
  unitId: 'unit',
  assigneeId: status === 'IN_PROGRESS' || status === 'CLOSED' ? 'executor' : null,
  description: 'The street light is broken',
  status,
  isPriority: false,
  slaStartedAt: NOW,
  dueAt: addHours(NOW, SETTINGS.resolutionHours),
  createdAt: NOW,
  closedAt: status === 'CLOSED' ? NOW : null,
  resolutionNo: status === 'CLOSED' ? 1 : 0,
  version: 3,
  ...over,
});
