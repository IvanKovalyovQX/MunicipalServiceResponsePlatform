import type { MediaFailure } from '@msrp/contracts';
import type { Complaint } from '../domain/complaint.ts';
import type { Position } from '../domain/history-cursor.ts';
import type { LogEntry } from '../domain/transitions.ts';
import type { ComplaintFile } from '../domain/visibility.ts';
import type { PublishedCity } from './ports.ts';

export interface SavedCity extends PublishedCity {
  /** Whether the public may see it. */
  readonly published: boolean;
}

export interface ListPage {
  readonly after: Position | null;
  /** One more is returned when others follow. */
  readonly limit: number;
}

export interface FollowedRejection {
  readonly complaint: Complaint;
  readonly rejectedAt: Date;
}

/** Reading for the public leaves out complaints of cities that are not published (OI-02). */
export interface ComplaintStore {
  history(objectId: string, page: ListPage): Promise<Complaint[]>;
  own(citizenId: string, objectId: string | null, page: ListPage): Promise<Complaint[]>;
  /** Open and in progress. */
  similar(objectId: string, categoryId: string, page: ListPage): Promise<Complaint[]>;
  findInPublishedCity(id: string): Promise<Complaint | null>;
  findOwn(citizenId: string, id: string): Promise<Complaint | null>;
  files(complaintIds: readonly string[]): Promise<ReadonlyMap<string, readonly ComplaintFile[]>>;
  /** The log entries of closings and reopenings, oldest first. */
  closings(complaintId: string): Promise<LogEntry[]>;
  isCityPublished(cityId: string): Promise<boolean>;
  /** Only a rejected complaint of a published city that this resident has joined (D-05). */
  findFollowedRejection(citizenId: string, id: string): Promise<FollowedRejection | null>;
  /** Which of these complaints the resident has joined. */
  joined(citizenId: string, complaintIds: readonly string[]): Promise<ReadonlySet<string>>;

  /** `check` gets the complaint as it stays until the end of the transaction. */
  subscribe(
    citizenId: string,
    id: string,
    check: (complaint: Complaint | null) => void,
  ): Promise<'DONE' | 'ERASED'>;
  unsubscribe(citizenId: string, id: string): Promise<void>;

  /** Each of these applies an event once. */
  applyFile(
    eventId: string,
    file: { readonly id: string; readonly failure: MediaFailure | null },
  ): Promise<void>;
  eraseCitizen(eventId: string, citizenId: string): Promise<void>;

  /** Every city there is. One that is not listed is hidden from the public. */
  saveCities(cities: readonly SavedCity[]): Promise<void>;
  isReachable(): Promise<boolean>;
}
