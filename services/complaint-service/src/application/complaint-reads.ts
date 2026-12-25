import type {
  ComplaintHistoryPage,
  ComplaintSubscription,
  FollowedComplaint,
  OwnComplaint,
  OwnComplaintPage,
  PublicComplaint,
  SimilarComplaintPage,
} from '@msrp/contracts';
import type { Clock } from '@msrp/service-kit';
import { closingsOf } from '../domain/closings.ts';
import { isActive, type Complaint } from '../domain/complaint.ts';
import type { Position } from '../domain/history-cursor.ts';
import { canReopen } from '../domain/transitions.ts';
import {
  authorFiles,
  isPublic,
  isTextMarked,
  notShown,
  publicFiles,
  type ComplaintFile,
  type FilesByUse,
} from '../domain/visibility.ts';
import {
  toEarlierView,
  toFileView,
  toFollowedView,
  toOwnEarlierView,
  toOwnEvidenceView,
  toOwnFileView,
  toOwnItem,
  toPublicFields,
} from './complaint-view.ts';
import type { ComplaintStore } from './complaint-store.ts';
import { readLinks } from './file-links.ts';
import type { Media } from './ports.ts';
import { readPageOf } from './page.ts';
import { conflict, notFound, unauthenticated } from './problems.ts';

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
    private readonly clock: Clock,
  ) {}

  async history(objectId: string, request: ListRequest): Promise<ComplaintHistoryPage> {
    const { items, nextCursor } = await readPageOf(
      `history ${objectId}`,
      request,
      byHistory,
      (it) => this.store.history(objectId, it),
    );
    const files = await this.store.files(items.map(({ id }) => id));
    return {
      items: items.map((complaint) => {
        const all = files.get(complaint.id) ?? [];
        return {
          ...toPublicFields(complaint, notShown(complaint, all)),
          ...(complaint.status === 'CLOSED' && {
            evidenceCount: publicFiles(complaint, all).evidence.length,
          }),
        };
      }),
      nextCursor,
    };
  }

  /** The same for everybody, also for the author and staff. */
  async publicPage(id: string): Promise<PublicComplaint> {
    const complaint = await this.findPublic(id);
    const all = await this.filesOf(id);
    const shown = publicFiles(complaint, all);
    const { files, evidence, earlier } = shown;
    const { links, filesUnavailable, closings } = await this.detailsOf(id, shown);
    return {
      ...toPublicFields(complaint, notShown(complaint, all)),
      files: files.map((file) => toFileView(file, links)),
      evidence: evidence.map((file) => toFileView(file, links)),
      ...(earlier.length > 0 && {
        earlierEvidence: earlier.map((round) => toEarlierView(round, closings, links)),
      }),
      filesUnavailable,
    };
  }

  async own(
    citizenId: string,
    objectId: string | null,
    request: ListRequest,
  ): Promise<OwnComplaintPage> {
    const { items, nextCursor } = await readPageOf(`own ${objectId}`, request, byCreation, (it) =>
      this.store.own(citizenId, objectId, it),
    );
    const files = await this.store.files(items.map(({ id }) => id));
    return { items: items.map((it) => toOwnItem(it, files.get(it.id) ?? [])), nextCursor };
  }

  async ownPage(citizenId: string, id: string): Promise<OwnComplaint> {
    const complaint = await this.store.findOwn(citizenId, id);
    if (!complaint) throw notFound();
    const all = await this.filesOf(id);
    const shown = authorFiles(complaint, all);
    const { files, evidence, earlier } = shown;
    const [{ links, filesUnavailable, closings }, isCityPublished] = await Promise.all([
      this.detailsOf(id, shown),
      this.store.isCityPublished(complaint.cityId),
    ]);
    const { description, closingComment, version, objectId, districtId, reopenUntil } = complaint;
    return {
      ...toOwnItem(complaint, all),
      version,
      // The map has no page for a city that is switched off (DF-18).
      ...(isCityPublished && { objectId, districtId }),
      ...(reopenUntil && { reopenUntil: reopenUntil.toISOString() }),
      canReopen: canReopen(complaint, this.clock.now()),
      description,
      ...(isTextMarked(complaint) && { descriptionHidden: true }),
      files: files.map((file) => toOwnFileView(complaint, file, links)),
      evidence: evidence.map((file) => toOwnEvidenceView(complaint, file, links)),
      earlierEvidence: earlier.map((round) => toOwnEarlierView(complaint, round, closings, links)),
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
    const { items, nextCursor } = await readPageOf(scope, request, byCreation, (it) =>
      this.store.similar(objectId, categoryId, it),
    );
    const ids = items.map(({ id }) => id);
    const [joined, files] = await Promise.all([
      this.store.joined(citizenId, ids),
      this.store.files(ids),
    ]);
    // They are not solved, so evidence of an earlier closing is a matter of their own page.
    const contentNote = (complaint: Complaint) => {
      const { content } = notShown(complaint, files.get(complaint.id) ?? []);
      return content ? { content } : {};
    };
    return {
      items: items.map((complaint) => ({
        ...toPublicFields(complaint, contentNote(complaint)),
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

  /** D-05. Any other complaint looks like an unknown one. */
  async followed(citizenId: string, id: string): Promise<FollowedComplaint> {
    const found = await this.store.findFollowedRejection(citizenId, id);
    if (!found) throw notFound();
    return toFollowedView(found.complaint, found.rejectedAt);
  }

  /** The links of the files, and when earlier evidence was given. */
  private async detailsOf(id: string, { files, evidence, earlier }: FilesByUse) {
    const linked = [...files, ...evidence, ...earlier.flatMap((round) => round.files)];
    const [links, log] = await Promise.all([
      readLinks(this.media, id, linked),
      earlier.length > 0 ? this.store.closings(id) : [],
    ]);
    return { ...links, closings: closingsOf(log) };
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
}
