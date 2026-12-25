import type {
  ComplaintHistoryPage,
  ComplaintSubscription,
  OwnComplaint,
  OwnComplaintPage,
  PublicComplaint,
  SimilarComplaintPage,
} from '@msrp/contracts';
import { isActive, type Complaint } from '../domain/complaint.ts';
import { decodePosition, encodePosition, type Position } from '../domain/history-cursor.ts';
import { authorFiles, isPublic, publicFiles, type ComplaintFile } from '../domain/visibility.ts';
import {
  toFileView,
  toOwnFileView,
  toOwnItem,
  toPublicFields,
  type LinksById,
} from './complaint-view.ts';
import type { ComplaintStore, ListPage } from './complaint-store.ts';
import { logError } from './log.ts';
import { CALL_MS, type Media } from './ports.ts';
import { badRequest, conflict, notFound, unauthenticated } from './problems.ts';

export interface ListRequest {
  readonly cursor: string | null;
  readonly limit: number;
}

const byCreation = ({ createdAt, id }: Complaint): Position => ({ group: 0, at: createdAt, id });
const byHistory = (complaint: Complaint): Position =>
  complaint.closedAt
    ? { group: 0, at: complaint.closedAt, id: complaint.id }
    : { ...byCreation(complaint), group: 1 };

/** Needs only the own database. Without media-service the pages have no links (NFR-06). */
export class ComplaintReads {
  constructor(
    private readonly store: ComplaintStore,
    private readonly media: Pick<Media, 'links'>,
  ) {}

  async history(objectId: string, request: ListRequest): Promise<ComplaintHistoryPage> {
    const { items, nextCursor } = await this.page(`history ${objectId}`, request, byHistory, (it) =>
      this.store.history(objectId, it),
    );
    const files = await this.store.files(items.map(({ id }) => id));
    return {
      items: items.map((complaint) => ({
        ...toPublicFields(complaint),
        ...(complaint.status === 'CLOSED' && {
          evidenceCount: publicFiles(complaint, files.get(complaint.id) ?? []).evidence.length,
        }),
      })),
      nextCursor,
    };
  }

  /** The same for everybody, also for the author and staff. */
  async publicPage(id: string): Promise<PublicComplaint> {
    const complaint = await this.findPublic(id);
    const { files, evidence } = publicFiles(complaint, await this.filesOf(id));
    const { links, filesUnavailable } = await this.linksOf(id, [...files, ...evidence]);
    return {
      ...toPublicFields(complaint),
      files: files.map((file) => toFileView(file, links)),
      evidence: evidence.map((file) => toFileView(file, links)),
      filesUnavailable,
    };
  }

  async own(
    citizenId: string,
    objectId: string | null,
    request: ListRequest,
  ): Promise<OwnComplaintPage> {
    const { items, nextCursor } = await this.page(`own ${objectId}`, request, byCreation, (it) =>
      this.store.own(citizenId, objectId, it),
    );
    const files = await this.store.files(items.map(({ id }) => id));
    return { items: items.map((it) => toOwnItem(it, files.get(it.id) ?? [])), nextCursor };
  }

  async ownPage(citizenId: string, id: string): Promise<OwnComplaint> {
    const complaint = await this.store.findOwn(citizenId, id);
    if (!complaint) throw notFound();
    const all = await this.filesOf(id);
    const { files, evidence } = authorFiles(complaint, all);
    const { links, filesUnavailable } = await this.linksOf(id, [...files, ...evidence]);
    const { description, closingComment } = complaint;
    return {
      ...toOwnItem(complaint, all),
      description,
      files: files.map((file) => toOwnFileView(file, links)),
      evidence: evidence.map((file) => toFileView(file, links)),
      ...(closingComment !== null && { closingComment }),
      filesUnavailable,
    };
  }

  async similar(
    citizenId: string,
    objectId: string,
    categoryId: string,
    request: ListRequest,
  ): Promise<SimilarComplaintPage> {
    const scope = `similar ${objectId} ${categoryId}`;
    const { items, nextCursor } = await this.page(scope, request, byCreation, (it) =>
      this.store.similar(objectId, categoryId, it),
    );
    const joined = await this.store.joined(
      citizenId,
      items.map(({ id }) => id),
    );
    return {
      items: items.map((complaint) => ({
        ...toPublicFields(complaint),
        own: complaint.authorId === citizenId,
        subscribed: joined.has(complaint.id),
      })),
      nextCursor,
    };
  }

  async subscription(citizenId: string, id: string): Promise<ComplaintSubscription> {
    const { authorId } = await this.findPublic(id);
    const joined = await this.store.joined(citizenId, [id]);
    return { own: authorId === citizenId, subscribed: joined.has(id) };
  }

  async subscribe(citizenId: string, id: string): Promise<void> {
    const result = await this.store.subscribe(citizenId, id, (complaint) => {
      if (!complaint || !isPublic(complaint)) throw notFound();
      if (complaint.authorId === citizenId) throw conflict('This is the own complaint');
      if (!isActive(complaint)) throw conflict('The complaint is closed');
    });
    if (result === 'ERASED') throw unauthenticated();
  }

  unsubscribe(citizenId: string, id: string): Promise<void> {
    return this.store.unsubscribe(citizenId, id);
  }

  /** A rejected complaint and one of a city that is switched off look like an unknown one. */
  private async findPublic(id: string): Promise<Complaint> {
    const complaint = await this.store.findInPublishedCity(id);
    if (!complaint || !isPublic(complaint)) throw notFound();
    return complaint;
  }

  private async filesOf(id: string): Promise<readonly ComplaintFile[]> {
    return (await this.store.files([id])).get(id) ?? [];
  }

  private async page(
    scope: string,
    { cursor, limit }: ListRequest,
    positionOf: (complaint: Complaint) => Position,
    read: (page: ListPage) => Promise<Complaint[]>,
  ) {
    const after = cursor === null ? null : decodePosition(scope, cursor);
    if (cursor !== null && !after) throw badRequest('cursor is not valid');
    const found = await read({ after, limit });
    const items = found.slice(0, limit);
    const last = found.length > limit ? items.at(-1) : undefined;
    return { items, nextCursor: last ? encodePosition(scope, positionOf(last)) : null };
  }

  /** Only for files that the caller has found to be visible. */
  private async linksOf(
    complaintId: string,
    files: readonly ComplaintFile[],
  ): Promise<{ links: LinksById; filesUnavailable: boolean }> {
    const ids = files.filter(({ status }) => status === 'READY').map(({ id }) => id);
    if (ids.length === 0) return { links: new Map(), filesUnavailable: false };
    try {
      const links = await this.media.links(complaintId, ids, CALL_MS);
      return { links: new Map(links.map((it) => [it.id, it])), filesUnavailable: false };
    } catch (error) {
      logError('no links', error, { complaintId });
      return { links: new Map(), filesUnavailable: true };
    }
  }
}
