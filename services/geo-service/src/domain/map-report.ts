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
    /** It was edited, and this update gives it back to OpenStreetMap. */
    readonly follows?: boolean;
  } | null;
  readonly staged: { readonly name: LocalizedText; readonly isSameOutline: boolean } | null;
}

/** What OpenStreetMap has for a district that stays as an admin edited it. */
export interface KeptFacts {
  readonly isGone: boolean;
  /** When it differs in either language. */
  readonly otherName?: LocalizedText;
  readonly otherBoundary: boolean;
}

export interface DistrictFigures {
  readonly name: LocalizedText;
  readonly oldName?: LocalizedText;
  readonly marks: DistrictMark[];
  /** Absent in an older report. */
  readonly edited?: KeptFacts;
  /** An admin asked that it follows OpenStreetMap again. */
  readonly follows?: true;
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
  /** Of the boundary in OpenStreetMap, null without one. Absent in an older report. */
  readonly sourceName?: LocalizedText | null;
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
  districts: readonly Pick<DistrictFigures, 'marks' | 'follows'>[],
): boolean =>
  objects.every((it) => it.added + it.changed + it.hidden + it.returned === 0) &&
  // Also with the same border and name: only a publication ends the request.
  districts.every(({ marks, follows }) => marks.length === 0 && !follows);

export type WarningKind = 'FIRST_MAP' | 'FOLLOWS_OSM' | 'DISTRICT_DISAPPEARS' | 'MANY_HIDDEN';
/** Without a district it is about the whole city. */
export interface MapWarning {
  readonly kind: WarningKind;
  readonly type?: ReportType;
  readonly district?: LocalizedText;
}

/** More than 10 percent, counted in whole numbers. */
const isMany = ({ hidden, now }: { readonly hidden: number; readonly now: number }) =>
  hidden * 10 > now;

/** What an admin has to look at before publishing (D-05). */
export function warningsOf({ mapPublishedAt, objects, districts }: MapReport): MapWarning[] {
  const manyOf = (
    figures: readonly {
      readonly type: ReportType;
      readonly now: number;
      readonly hidden: number;
    }[],
    of: Pick<MapWarning, 'district'>,
  ) => figures.filter(isMany).map(({ type }): MapWarning => ({ kind: 'MANY_HIDDEN', type, ...of }));
  return [
    // It cannot be taken back, and its source is fixed from then on.
    ...(mapPublishedAt ? [] : [{ kind: 'FIRST_MAP' } as const]),
    // By the name that it has now, which the admin chose it by.
    ...districts.flatMap(({ name, oldName, follows }): MapWarning[] =>
      follows ? [{ kind: 'FOLLOWS_OSM', district: oldName ?? name }] : [],
    ),
    ...manyOf(objects, {}),
    ...districts.flatMap(({ name: district, marks, objects: own }): MapWarning[] =>
      marks.includes('DISAPPEARING')
        ? [{ kind: 'DISTRICT_DISAPPEARS', district }]
        : manyOf(own, { district }),
    ),
  ];
}
