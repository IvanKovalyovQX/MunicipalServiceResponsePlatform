import type { LocalizedText } from './map.ts';

export const REPORT_TYPES = ['BUILDING', 'STREET_SEGMENT', 'AREA'] as const;
export type ReportType = (typeof REPORT_TYPES)[number];

/** What publishing would do to the objects of one type. */
export interface ObjectFigures {
  readonly type: ReportType;
  readonly now: number;
  readonly added: number;
  readonly changed: number;
  readonly hidden: number;
  readonly returned: number;
  readonly after: number;
  readonly keptAsEdited: number;
}

export type DistrictMark = 'NEW' | 'RENAMED' | 'RETURNED' | 'DISAPPEARING' | 'BOUNDARY';

/** A district of the live map, of the new data, or of both. */
export interface DistrictRow {
  readonly live: {
    readonly name: LocalizedText;
    readonly isActive: boolean;
    readonly isEdited: boolean;
  } | null;
  readonly staged: { readonly name: LocalizedText; readonly isSameOutline: boolean } | null;
}

export interface DistrictFigures {
  readonly name: LocalizedText;
  readonly oldName?: LocalizedText;
  readonly marks: DistrictMark[];
  readonly objects: {
    readonly type: ReportType;
    readonly now: number;
    readonly hidden: number;
  }[];
}

export interface MapReport {
  readonly upToDate: boolean;
  /** The oldest part of the data. */
  readonly dataDate?: string;
  readonly mapPublishedAt?: string;
  readonly objects: ObjectFigures[];
  readonly movedObjects: number;
  readonly districts: DistrictFigures[];
  readonly editedDistricts: number;
  readonly quality: {
    readonly buildingsWithoutAddress: number;
    readonly objectsOutsideDistricts: number;
    readonly overlappingBuildings: number;
    readonly overlappingDistricts: number;
    readonly distantLabels: number;
  };
}

/** What an admin edited stays as it is, whatever the new data says. */
export function districtMarks({ live, staged }: DistrictRow): DistrictMark[] {
  if (!live) return ['NEW'];
  if (live.isEdited) return [];
  if (!staged) return live.isActive ? ['DISAPPEARING'] : [];
  const marks: DistrictMark[] = [];
  if (!live.isActive) marks.push('RETURNED');
  if (live.name.uk !== staged.name.uk || live.name.en !== staged.name.en) marks.push('RENAMED');
  if (!staged.isSameOutline) marks.push('BOUNDARY');
  return marks;
}

export const isUpToDate = (
  objects: readonly ObjectFigures[],
  districts: readonly Pick<DistrictFigures, 'marks'>[],
): boolean =>
  objects.every((it) => it.added + it.changed + it.hidden + it.returned === 0) &&
  districts.every(({ marks }) => marks.length === 0);
