import { randomUUID } from 'node:crypto';
import type { MediaItem, MediaKind, UnattachedMediaPage, UploadTicket } from '@msrp/contracts';
import type { FileLimits } from '@msrp/contracts/internal';
import { ProblemError, toApiPage, type Clock, type PageRequest } from '@msrp/service-kit';
import { effectiveLimit } from '../domain/limits.ts';
import { after, LINK_SECONDS, UPLOAD_MS, type Media, type Owner } from '../domain/media.ts';
import type { Discard } from './discard.ts';
import { OutageError, type CityLimits, type MediaStore, type Storage } from './ports.ts';
import {
  catalogDown,
  conflict,
  invalid,
  noPlace,
  notFound,
  overLimit,
  unauthenticated,
} from './problems.ts';

export interface UploadWish {
  readonly kind: MediaKind;
  readonly size: number;
  readonly cityId: string;
}

export interface UploadsOptions {
  readonly store: MediaStore;
  readonly storage: Storage;
  readonly limits: CityLimits;
  readonly discard: Discard;
  readonly clock: Clock;
}

/** What the person who uploads can do with an own file. */
export class Uploads {
  constructor(private readonly options: UploadsOptions) {}

  async request(owner: Owner, { kind, size, cityId }: UploadWish): Promise<UploadTicket> {
    const { store, storage, clock } = this.options;
    const limits = await this.cityLimits(cityId);
    // An executor finishes existing complaints also in a city that is switched off (OI-04).
    if (owner.type === 'RESIDENT' && !limits?.published) throw invalid('cityId');
    if (!limits) throw catalogDown();
    const limitBytes = effectiveLimit(
      kind === 'PHOTO' ? limits.maxPhotoBytes : limits.maxVideoBytes,
    );
    if (size > limitBytes) throw overLimit();

    const id = randomUUID();
    const now = clock.now();
    const wait = await store.add({ id, owner, cityId, kind, size, limitBytes }, now);
    if (wait === 'ERASED') throw unauthenticated();
    if (wait !== null) throw noPlace(wait);
    const upload = await storage.uploadForm(id, size);
    return { id, upload, expiresAt: after(now, UPLOAD_MS).toISOString() };
  }

  async complete(owner: Owner, id: string): Promise<MediaItem> {
    const { store, storage, clock } = this.options;
    const media = await store.findOwn(owner, id);
    if (!media) throw notFound();
    if (media.status !== 'UPLOADING') return this.toItem(media);
    if (!(await storage.hasUpload(id))) throw conflict('Nothing has been uploaded yet');
    const completed = await store.complete(owner, id, clock.now());
    if (!completed) throw notFound();
    return this.toItem(completed);
  }

  async get(owner: Owner, id: string): Promise<MediaItem> {
    const media = await this.options.store.findOwn(owner, id);
    if (!media) throw notFound();
    return this.toItem(media);
  }

  /** DF-11: everything that a person can still use or remove, in every state. */
  async list(owner: Owner, page: PageRequest): Promise<UnattachedMediaPage> {
    const { store, clock } = this.options;
    const found = await store.findUnattached(owner, page, clock.now());
    if (!found) {
      throw new ProblemError(400, 'VALIDATION_FAILED', 'Invalid request', 'cursor is not valid');
    }
    const { items, nextCursor } = toApiPage(found, page.limit);
    const files = items.map(async (media) => ({
      ...(await this.toItem(media)),
      cityId: media.cityId,
    }));
    return { items: await Promise.all(files), nextCursor };
  }

  async remove(owner: Owner, id: string): Promise<void> {
    const { store, discard, clock } = this.options;
    const outcome = await store.remove(owner, id, clock.now());
    if (outcome === 'NOT_FOUND') throw notFound();
    if (outcome === 'ATTACHED') throw conflict('The file belongs to a complaint');
    await discard.files([id]);
  }

  private async cityLimits(cityId: string): Promise<FileLimits | null> {
    try {
      return await this.options.limits.of(cityId);
    } catch (error) {
      if (error instanceof OutageError) throw catalogDown();
      throw error;
    }
  }

  private async toItem(media: Media): Promise<MediaItem> {
    const { id, kind, status, size, reason, expiresAt, attachment, previewKey } = media;
    const now = this.options.clock.now();
    return {
      id,
      kind,
      status,
      size,
      attached: attachment !== null,
      ...(reason && { reason }),
      ...(expiresAt && { expiresAt: expiresAt.toISOString() }),
      // Who may see an attached file is the decision of complaint-service.
      ...(previewKey &&
        !attachment && {
          preview: {
            url: await this.options.storage.link(previewKey, now),
            expiresAt: after(now, LINK_SECONDS * 1000).toISOString(),
          },
        }),
    };
  }
}
