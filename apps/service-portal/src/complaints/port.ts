import { queryOptions } from '@tanstack/react-query';
import type {
  AdminCity,
  Category,
  City,
  CityLimits,
  District,
  GeoObject,
  ModerateComplaint,
  ModerationPage,
  ModerationResult,
  RejectionReason,
  StaffActionResult,
  StaffComplaint,
  StaffComplaintPage,
  StaffComplaintUnits,
  StaffMe,
  UnattachedMedia,
} from '@msrp/contracts';
import type { FilesPort } from '@msrp/ui/complaints';
import { ApiError } from '@msrp/ui/http';
import type { ActionBodies } from '../api.ts';

/** What the pages about complaints need from the server. */
export interface ComplaintsPort extends FilesPort {
  listCities: (signal?: AbortSignal) => Promise<City[]>;
  /** Also disabled ones. Only for a platform admin. */
  listAllCities: (signal?: AbortSignal) => Promise<AdminCity[]>;
  listDistricts: (cityId: string, signal?: AbortSignal) => Promise<District[]>;
  listCategories: (cityId: string, signal?: AbortSignal) => Promise<Category[]>;
  listRejectionReasons: (cityId: string, signal?: AbortSignal) => Promise<RejectionReason[]>;
  getLimits: (cityId: string, signal?: AbortSignal) => Promise<CityLimits>;
  getObject: (id: string, signal?: AbortSignal) => Promise<GeoObject>;
  listComplaints: (
    filters: string,
    cursor: string | null,
    signal?: AbortSignal,
  ) => Promise<StaffComplaintPage>;
  listComplaintUnits: (cityId: string | null, signal?: AbortSignal) => Promise<StaffComplaintUnits>;
  getComplaint: (id: string, signal?: AbortSignal) => Promise<StaffComplaint>;
  act: <A extends keyof ActionBodies>(
    id: string,
    action: A,
    body: ActionBodies[A],
  ) => Promise<StaffActionResult>;
  listModeration: (cursor: string | null, signal?: AbortSignal) => Promise<ModerationPage>;
  moderate: (id: string, body: ModerateComplaint) => Promise<ModerationResult>;
  listMedia: (signal?: AbortSignal) => Promise<UnattachedMedia[]>;
  /** How long to ask about a file that is being processed. */
  readonly giveUpMs?: number;
}

/** Every key has the person in it, because each sees something else. */
export const keys = {
  list: (staffId: string, query: string) => ['staff', 'complaints', staffId, 'list', query],
  lists: (staffId: string) => ['staff', 'complaints', staffId, 'list'],
  units: (staffId: string, cityId: string | null) => [
    ...['staff', 'complaints', staffId, 'units'],
    cityId,
  ],
  card: (staffId: string, id: string) => ['staff', 'complaints', staffId, 'card', id],
  moderation: (staffId: string) => ['staff', 'complaints', staffId, 'moderation'],
  media: (staffId: string) => ['staff', 'complaints', staffId, 'media'],
  cities: ['cities'],
  allCities: (staffId: string) => ['staff', 'cities', staffId],
  districts: (cityId: string) => ['districts', cityId],
  categories: (cityId: string) => ['categories', cityId],
  reasons: (cityId: string) => ['rejection-reasons', cityId],
  limits: (cityId: string) => ['limits', cityId],
  object: (id: string) => ['object', id],
};

const isMissing = (error: unknown) => error instanceof ApiError && error.status === 404;
/** Districts and categories of a city that is switched off are not public: then there are none. */
export const noneIfOff = <T>(answer: Promise<T[]>): Promise<T[]> =>
  answer.catch((error: unknown) => {
    if (isMissing(error)) return [];
    throw error;
  });

/** They may change while a form is open. */
export const limitsOf = (port: Pick<ComplaintsPort, 'getLimits'>, cityId: string) =>
  queryOptions({
    queryKey: keys.limits(cityId),
    staleTime: 0,
    queryFn: ({ signal }) => port.getLimits(cityId, signal),
  });

/**
 * Units, categories and districts of a city, also of a disabled one. Only a platform admin names
 * the city: everybody else has one.
 */
export const filtersOf = (
  port: Pick<ComplaintsPort, 'listComplaintUnits'>,
  me: Pick<StaffMe, 'id' | 'city'>,
  cityId: string,
) => {
  const named = me.city ? null : cityId;
  return queryOptions({
    queryKey: keys.units(me.id, named),
    queryFn: ({ signal }) => port.listComplaintUnits(named, signal),
  });
};
