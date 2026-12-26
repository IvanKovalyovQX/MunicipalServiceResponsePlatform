import type { LocalizedText } from '@msrp/contracts';
import { isSameText } from './category-texts.ts';
import { unitId } from './ids.ts';

export interface Department {
  readonly id: string;
  readonly cityId: string;
  /** Never used again, so a department with the same name later gets other units (D-21). */
  readonly code: string;
  readonly name: LocalizedText;
  readonly enabled: boolean;
  /** Grows with every saved change. */
  readonly version: number;
}
export interface DepartmentUnit {
  readonly districtId: string;
  readonly unitId: string;
}

/** The department after a change, or null when nothing is different. */
export function renameDepartment(known: Department, name: LocalizedText): Department | null {
  if (isSameText(known.name, name)) return null;
  return { ...known, name, version: known.version + 1 };
}

/** One in every district, active or not: the synchronisation computes the same IDs (D-10). */
export const unitsOf = (
  { code }: Pick<Department, 'code'>,
  districtIds: readonly string[],
): DepartmentUnit[] =>
  districtIds.map((districtId) => ({ districtId, unitId: unitId(districtId, code) }));

/** What still leads to a department. */
export interface DepartmentUse {
  /** The main department of a category, also of a disabled one. */
  readonly categories: boolean;
  readonly routes: boolean;
}
export type DepartmentRefusal = 'VERSION_CONFLICT' | keyof DepartmentUse;

/** D-11, in the order of spec 4.2. */
export function closingRefusal(
  { version }: Pick<Department, 'version'>,
  seenVersion: number,
  use: DepartmentUse,
): DepartmentRefusal | null {
  if (version !== seenVersion) return 'VERSION_CONFLICT';
  if (use.categories) return 'categories';
  return use.routes ? 'routes' : null;
}
