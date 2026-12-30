import type {
  Category,
  CityLimits,
  ComplaintHistoryItem,
  FollowedComplaint,
  OwnComplaint,
  OwnComplaintItem,
  PublicComplaint,
  SignedLink,
  SimilarComplaint,
  UnattachedMedia,
} from '@msrp/contracts';
import type { Paged } from './paged.ts';
import type { DraftFile, FileState } from './draft-files.ts';

/** Test data for stories only. */
const KYIV = 'Europe/Kyiv';
const category = (id: string, uk: string, en: string, examples: [string, string], enabled = true) =>
  ({
    ...{ id, name: { uk, en }, examples: { uk: examples[0], en: examples[1] }, enabled },
  }) satisfies Category;
export const roads = category('roads', 'Покриття доріг', 'Road surfacing', [
  'Ями, тріщини, провалля',
  'Holes, cracks, sinkholes',
]);
export const lights = category('lights', 'Освітлення', 'Lighting', [
  'Не горить ліхтар',
  'A street light is out',
]);
export const closedCategory = category('old', 'Стара категорія', 'Old category', ['', ''], false);
export const limits: CityLimits = {
  ...{ maxPhotos: 5, maxPhotoBytes: 10_485_760, maxVideos: 1, maxVideoBytes: 104_857_600 },
  complaintsPerDay: 10,
};

const object = {
  type: 'BUILDING' as const,
  title: { uk: 'вулиця Центральна, 6', en: 'Tsentralna Street, 6' },
  detail: null,
  districtName: { uk: 'Західний район', en: 'West District' },
};
const facts = {
  category: { id: roads.id, name: roads.name },
  /** Half past midnight in Kyiv on 21 December, but still 20 December elsewhere. */
  createdAt: '2026-12-20T22:30:00Z',
  timeZone: KYIV,
  cityId: 'city',
  object,
};
const place = { districtId: 'west', objectId: 'house' };
export const open: ComplaintHistoryItem = { ...facts, ...place, id: 'open', status: 'OPEN' };
export const inProgress: ComplaintHistoryItem = { ...open, id: 'taken', status: 'IN_PROGRESS' };
export const closed: ComplaintHistoryItem = {
  ...open,
  ...{ id: 'closed', status: 'CLOSED', closedAt: '2026-12-23T10:00:00Z', evidenceCount: 2 },
};
/** What a resident typed. It is the same in both languages. */
export const TYPED = '2026-12-20: 15 / 40 / 7';
/** As long as a description can be, without a place to break the line. */
export const UNBROKEN = '0'.repeat(2000);

const picture = (colour: string, width = 400, height = 300) =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="${width}" height="${height}" fill="${colour}"/></svg>`,
  )}`;
const link = (url: string): SignedLink => ({ url, expiresAt: '2026-12-25T12:00:00Z' });
export const photo = (colour = '#7c9a92') => ({
  ...{ kind: 'PHOTO' as const, preview: link(picture(colour)), file: link(picture(colour)) },
});
/** Higher than wide, as a phone takes it. */
export const portrait = {
  ...{ kind: 'PHOTO' as const, preview: link(picture('#46708a', 300, 400)) },
  file: link(picture('#46708a', 300, 400)),
};
export const video = {
  ...{ kind: 'VIDEO' as const, preview: link(picture('#334')), file: link('data:video/mp4,') },
};

export const publicPage: PublicComplaint = {
  ...open,
  ...{ files: [], evidence: [], filesUnavailable: false },
};
export const closedPage: PublicComplaint = {
  ...publicPage,
  ...{ status: 'CLOSED', closedAt: closed.closedAt, evidence: [photo(), video] },
};

export const ownItem: OwnComplaintItem = {
  ...facts,
  ...{ id: 'own', number: 1024, status: 'OPEN', failedFiles: 'NONE' },
};
const rejection = {
  reason: { code: 'SPAM', name: { uk: 'Спам', en: 'Spam' } },
  comment: '№ 17 / 2026',
};
export const rejectedItem: OwnComplaintItem = {
  ...ownItem,
  ...{ id: 'rejected', number: 1025, status: 'REJECTED', rejection },
};
export const failedItem: OwnComplaintItem = {
  ...ownItem,
  ...{ id: 'failed', number: 1026, failedFiles: 'ALL' },
};
export const closedItem: OwnComplaintItem = {
  ...ownItem,
  ...{ id: 'closed', number: 1027, status: 'CLOSED', closedAt: closed.closedAt },
};
const content = { description: TYPED, files: [photo()], evidence: [], filesUnavailable: false };
const reads = {
  ...{ cityId: 'city', districtId: 'west', objectId: 'house' },
  ...{ version: 1, canReopen: false, earlierEvidence: [] },
};
export const ownPage: OwnComplaint = {
  ...{ ...ownItem, ...content, ...reads, failedFiles: 'SOME' },
  files: [
    { ...photo(), status: 'READY' },
    { kind: 'PHOTO', status: 'PROCESSING' },
    { kind: 'PHOTO', status: 'FAILED', reason: 'DAMAGED' },
    { ...video, status: 'READY' },
  ],
};
export const rejectedPage: OwnComplaint = {
  ...{ ...rejectedItem, ...content, ...reads },
  files: [{ ...photo(), status: 'READY' }],
};
export const resolvedPage: OwnComplaint = {
  ...{ ...rejectedPage, ...closedItem, rejection: undefined },
  ...{ evidence: [photo('#a7b77a')], closingComment: '№ 18 / 2026' },
  ...{ version: 3, canReopen: true, reopenUntil: '2026-12-30T10:00:42Z' },
};
/** Closed twice before, newest first. */
export const earlierRounds: OwnComplaint['earlierEvidence'] = [
  {
    ...{ closedAt: '2026-12-22T22:30:00Z', closingComment: '№ 19 / 2026' },
    ...{ reopenedAt: '2026-12-24T10:00:00Z', reopenReason: '19 / 2' },
    files: [photo('#a7b77a'), photo('#7c9a92')],
  },
  {
    ...{ closedAt: '2026-12-21T10:00:00Z', reopenedAt: '2026-12-22T10:00:00Z' },
    ...{ reopenReason: '18 / 1', files: [video] },
  },
];
export const reopenedPage: OwnComplaint = {
  ...ownPage,
  ...{ version: 7, files: rejectedPage.files, failedFiles: 'NONE', earlierEvidence: earlierRounds },
};
export const followed: FollowedComplaint = {
  ...{ id: 'followed', status: 'REJECTED', category: facts.category, timeZone: KYIV },
  ...{ createdAt: facts.createdAt, rejectedAt: '2026-12-23T22:30:00Z' },
  reason: { name: rejection.reason.name },
};

export const similar: SimilarComplaint = { ...open, id: 'similar', own: false, subscribed: false };

export const page = <T>(items: readonly T[], change: Partial<Paged<T>> = {}): Paged<T> => ({
  ...{ items, hasMore: false, isLoadingMore: false, moreFailed: false, onMore: () => undefined },
  ...change,
});
export const ready = <T>(data: T) => ({ status: 'ready', data }) as const;

export const draftFile = (
  name: string | null,
  state: FileState,
  kind: DraftFile['kind'] = 'PHOTO',
): DraftFile => ({
  key: `${name}-${state.status}`,
  id: `${name}-${state.status}`,
  name,
  kind,
  state,
});
export const small = picture('#7c9a92');

export const earlier = (
  id: string,
  status: UnattachedMedia['status'],
  change: Partial<UnattachedMedia> = {},
): UnattachedMedia => ({
  ...{ id, cityId: 'city', kind: 'PHOTO', status, size: 1000, attached: false },
  expiresAt: '2026-12-25T22:15:00Z',
  ...(status === 'READY' && { preview: link(small) }),
  ...change,
});
