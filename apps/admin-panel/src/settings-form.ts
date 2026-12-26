import type { CitySettings, FieldReason } from '@msrp/contracts';
import { SETTING_FIELDS, SETTING_RANGES, type SettingField } from '@msrp/contracts/city-settings';

export type SettingTexts = Readonly<Record<SettingField, string>>;

/** Not a whole number of days or MB. Only possible when it was not set on this page. */
export const isOdd = (field: SettingField, stored: number) =>
  stored % SETTING_RANGES[field].size !== 0;

/** What stands in a field at first. An odd value cannot be shown there, so the field is empty. */
export const toText = (field: SettingField, stored: number) =>
  isOdd(field, stored) ? '' : String(stored / SETTING_RANGES[field].size);

export const toTexts = (stored: CitySettings): SettingTexts => ({
  resolutionHours: toText('resolutionHours', stored.resolutionHours),
  reopenWindowHours: toText('reopenWindowHours', stored.reopenWindowHours),
  complaintsPerDay: toText('complaintsPerDay', stored.complaintsPerDay),
  maxPhotos: toText('maxPhotos', stored.maxPhotos),
  maxPhotoBytes: toText('maxPhotoBytes', stored.maxPhotoBytes),
  maxVideos: toText('maxVideos', stored.maxVideos),
  maxVideoBytes: toText('maxVideoBytes', stored.maxVideoBytes),
});

/** The stored value that a text asks for, or what is wrong with it. An unchanged one may stay. */
export function fromText(
  field: SettingField,
  text: string,
  stored: number,
): number | Extract<FieldReason, 'REQUIRED' | 'INVALID'> {
  const { size, min, max } = SETTING_RANGES[field];
  const typed = text.trim();
  if (typed === '') return isOdd(field, stored) ? stored : 'REQUIRED';
  if (!/^\d+$/.test(typed)) return 'INVALID';
  const count = Number(typed);
  if (count * size === stored) return stored;
  return count >= min && count <= max ? count * size : 'INVALID';
}

export type WantedField = `wanted.${SettingField}`;
/** Named as the server names them in its answer. */
export const WANTED_FIELDS = SETTING_FIELDS.map((field): WantedField => `wanted.${field}`);

/** What to send, and the fields that are wrong. Nothing is sent while there is one. */
export function readTexts(texts: SettingTexts, seen: CitySettings) {
  const wanted = { ...seen };
  const reasons: Partial<Record<WantedField, FieldReason>> = {};
  for (const field of SETTING_FIELDS) {
    const value = fromText(field, texts[field], seen[field]);
    if (typeof value === 'number') wanted[field] = value;
    else reasons[`wanted.${field}`] = value;
  }
  return { wanted, reasons };
}
