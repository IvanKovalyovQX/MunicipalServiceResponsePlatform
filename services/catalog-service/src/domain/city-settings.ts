import type { CitySettings } from '@msrp/contracts';
import { SETTING_FIELDS, SETTING_RANGES, type SettingField } from '@msrp/contracts/city-settings';

/** The settings in which two readings of a city differ. */
export const differing = (one: CitySettings, other: CitySettings): SettingField[] =>
  SETTING_FIELDS.filter((field) => one[field] !== other[field]);

/** ADM-08. Whole days and megabytes only, and never zero. */
export function isAllowed(field: SettingField, value: number): boolean {
  const { size, min, max } = SETTING_RANGES[field];
  return value % size === 0 && value >= min * size && value <= max * size;
}
