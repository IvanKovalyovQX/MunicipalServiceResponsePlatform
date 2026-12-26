import type { CitySettings } from './index.ts';

const DAY = 24;
const MEGABYTE = 1024 * 1024;

/** ADM-08. What an admin may choose, in units of `size` stored hours, files or bytes. */
export const SETTING_RANGES = {
  resolutionHours: { size: DAY, min: 1, max: 365 },
  reopenWindowHours: { size: DAY, min: 1, max: 90 },
  complaintsPerDay: { size: 1, min: 1, max: 100 },
  maxPhotos: { size: 1, min: 1, max: 20 },
  maxPhotoBytes: { size: MEGABYTE, min: 1, max: 50 },
  maxVideos: { size: 1, min: 1, max: 5 },
  maxVideoBytes: { size: MEGABYTE, min: 1, max: 256 },
} as const satisfies Record<keyof CitySettings, { size: number; min: number; max: number }>;

export type SettingField = keyof typeof SETTING_RANGES;
export const SETTING_FIELDS = Object.keys(SETTING_RANGES) as readonly SettingField[];
