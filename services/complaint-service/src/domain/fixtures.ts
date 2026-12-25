import type {
  Actor,
  Complaint,
  ComplaintStatus,
  MediaFile,
  ObjectSnapshot,
  StaffActor,
} from './complaint.ts';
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
  rejectionReasons: [
    { code: 'SPAM', name: { uk: 'Спам', en: 'Spam' } },
    { code: 'DUPLICATE', name: { uk: 'Дублікат', en: 'Duplicate' } },
  ],
};
export const AUTHOR: Actor = { type: 'RESIDENT', id: 'author' };
export const EXECUTOR = {
  ...{ type: 'STAFF', id: 'executor', role: 'EXECUTOR', revision: 1 },
} as const satisfies StaffActor;
export const PORTAL_ADMIN = {
  ...{ type: 'STAFF', id: 'admin', role: 'PORTAL_ADMIN', revision: 1 },
} as const satisfies StaffActor;

export const SNAPSHOT: ObjectSnapshot = {
  type: 'BUILDING',
  title: { uk: 'Тестова вулиця, 1', en: '1 Test Street' },
  detail: null,
  districtName: { uk: 'Західний район', en: 'West District' },
};
export const ROAD = { uk: 'Дорожнє покриття', en: 'Road surfacing' };

export const file = (over: Partial<MediaFile> = {}): MediaFile => ({
  id: 'media',
  ownerId: 'executor',
  type: 'PHOTO',
  status: 'READY',
  ...over,
});

export const complaint = (status: ComplaintStatus, over: Partial<Complaint> = {}): Complaint => ({
  id: 'complaint',
  number: 100_001,
  authorId: 'author',
  cityId: 'city',
  cityTimezone: 'Europe/Kyiv',
  districtId: 'district',
  objectId: 'object',
  objectSnapshot: SNAPSHOT,
  categoryId: 'category',
  categoryName: ROAD,
  unitId: 'unit',
  assigneeId: status === 'IN_PROGRESS' || status === 'CLOSED' ? 'executor' : null,
  assigneeRevision: status === 'IN_PROGRESS' || status === 'CLOSED' ? 1 : null,
  description: 'The street light is broken',
  status,
  moderationStatus: 'PENDING',
  moderationVersion: 0,
  isPriority: false,
  slaStartedAt: NOW,
  dueAt: addHours(NOW, SETTINGS.resolutionHours),
  createdAt: NOW,
  closedAt: status === 'CLOSED' ? NOW : null,
  reopenUntil: status === 'CLOSED' ? addHours(NOW, SETTINGS.reopenWindowHours) : null,
  resolutionNo: status === 'CLOSED' ? 1 : 0,
  closingComment: null,
  rejection: null,
  version: 3,
  ...over,
});
