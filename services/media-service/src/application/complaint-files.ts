import type { MediaFacts, MediaLinks } from '@msrp/contracts/internal';
import { ProblemError, type Clock } from '@msrp/service-kit';
import {
  after,
  LINK_SECONDS,
  type Attachment,
  type AttachWish,
  type Media,
} from '../domain/media.ts';
import type { Discard } from './discard.ts';
import type { MediaStore, Storage } from './ports.ts';
import { notFound } from './problems.ts';

export interface ComplaintFilesOptions {
  readonly store: MediaStore;
  readonly storage: Storage;
  readonly discard: Discard;
  readonly clock: Clock;
}

const toFacts = (media: Media): MediaFacts => {
  const { id, kind, status, reason, size, ownerType, ownerId, cityId, attachment } = media;
  return {
    id,
    kind,
    status,
    ...(reason && { reason }),
    size,
    ownerType,
    ...(ownerId && { ownerId }),
    cityId,
    ...(attachment && {
      attachment: {
        complaintId: attachment.complaintId,
        purpose: attachment.purpose,
        ...(attachment.resolutionNo !== null && { resolutionNo: attachment.resolutionNo }),
      },
    }),
  };
};

/** What complaint-service may do. It decides who sees an attached file. */
export class ComplaintFiles {
  constructor(private readonly options: ComplaintFilesOptions) {}

  async attach(ids: readonly string[], wish: AttachWish): Promise<MediaFacts[]> {
    const result = await this.options.store.attach(ids, wish, this.options.clock.now());
    if (!('refusal' in result)) return result.map(toFacts);
    const { refusal, position } = result;
    throw refusal === 'NOT_FOUND'
      ? new ProblemError(404, 'NOT_FOUND', 'File not found', `mediaIds[${position}]`)
      : new ProblemError(409, 'CONFLICT', 'The file cannot be attached', `mediaIds[${position}]`);
  }

  async release(ids: readonly string[], attachment: Attachment): Promise<void> {
    const { store, discard, clock } = this.options;
    await discard.files(await store.release(ids, attachment, clock.now()));
  }

  async facts(ids: readonly string[]): Promise<MediaFacts[]> {
    return inOrder(ids, await this.options.store.findMany(ids)).map(toFacts);
  }

  async links(complaintId: string, ids: readonly string[]): Promise<MediaLinks[]> {
    const { store, storage, clock } = this.options;
    const found = inOrder(ids, await store.findMany(ids)).filter(
      ({ attachment }) => attachment?.complaintId === complaintId,
    );
    if (found.length !== ids.length) throw notFound();
    const now = clock.now();
    const link = async (key: string) => ({
      url: await storage.link(key, now),
      expiresAt: after(now, LINK_SECONDS * 1000).toISOString(),
    });
    return Promise.all(
      found.map(async ({ id, status, fileKey, previewKey }) => ({
        id,
        status,
        ...(fileKey && { file: await link(fileKey) }),
        ...(previewKey && { preview: await link(previewKey) }),
      })),
    );
  }
}

const inOrder = (ids: readonly string[], media: readonly Media[]) =>
  ids.flatMap((id) => media.find((item) => item.id === id) ?? []);
