import type { LocalizedName } from './complaint.ts';

export interface RejectionReason {
  readonly code: string;
  readonly name: LocalizedName;
}

/** City settings from catalog-service. They are never replaced by constants in this service. */
export interface ComplaintSettings {
  readonly resolutionHours: number;
  readonly reopenWindowHours: number;
  readonly complaintsPerDay: number;
  readonly maxPhotos: number;
  readonly maxVideos: number;
  readonly rejectionReasons: readonly RejectionReason[];
}

export interface Clock {
  now(): Date;
}

export const addHours = (date: Date, hours: number) => new Date(date.getTime() + hours * 3_600_000);
