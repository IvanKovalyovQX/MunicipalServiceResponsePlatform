import type {
  AdminCategory,
  AdminCategoryRouting,
  AdminDepartment,
  AdminRejectionReason,
  AdminRoutingRule,
  AdminUnit,
  CategoryPage,
  CitySettings,
  RejectionReasons,
  UnitPage,
} from '@msrp/contracts';
import type { CatalogOptions } from '../../src/catalog.controller.ts';
import type { ForwardRequest, UpstreamResponse } from '../../src/upstream.ts';
import { limits } from './complaint-stub.ts';

const units: UnitPage = {
  items: [
    {
      id: '0d6f2f3e-52c5-5c0a-9d55-3f5a5b7a1c01',
      districtId: 'b3b8f6a2-0c57-4c36-8a53-9f6a1f0e2d11',
      name: { uk: 'Електрослужба', en: 'Electrical service' },
    },
  ],
  nextCursor: null,
};
const categories: CategoryPage = {
  items: [
    {
      id: '1e7f2f3e-52c5-5c0a-9d55-3f5a5b7a1c02',
      name: { uk: 'Дорожнє покриття', en: 'Road surfacing' },
      examples: { uk: 'Яма', en: 'Pothole' },
      enabled: true,
    },
  ],
  nextCursor: null,
};

const reasons: RejectionReasons = {
  items: [{ code: 'DUPLICATE', name: { uk: 'Повтор', en: 'Duplicate' } }],
};

const answerTo = (path: string) => {
  if (path.endsWith('/rejection-reasons')) return reasons;
  if (path.endsWith('/limits')) return limits;
  return path.endsWith('/units') ? units : categories;
};

const department: AdminDepartment = {
  id: '96b15dda-cf1d-5368-86b8-0b2ae8e2912f',
  name: { uk: 'Дорожня служба', en: 'Road service' },
  ...{ enabled: true, version: 1 },
};
const adminCategory: AdminCategory = {
  id: '1e7f2f3e-52c5-4c0a-9d55-3f5a5b7a1c03',
  name: { uk: 'Дорожнє покриття', en: 'Road surfacing' },
  examples: { uk: 'Яма', en: 'Pothole' },
  ...{ enabled: true, departmentId: department.id, version: 1 },
};
const districtName = { uk: 'Подільський район', en: 'Podilskyi District' };
const unit: AdminUnit = {
  id: '0d6f2f3e-52c5-4c0a-9d55-3f5a5b7a1c01',
  districtId: 'b3b8f6a2-0c57-4c36-8a53-9f6a1f0e2d11',
  departmentId: department.id,
  ...{ districtName, districtActive: true, overdueThresholdPercent: 35 },
};
const rule: AdminRoutingRule = {
  district: { id: unit.districtId, name: districtName, active: true },
  unit: {
    ...{ id: unit.id, districtId: unit.districtId, departmentId: department.id },
    ...{ departmentName: department.name, districtName, active: true },
  },
};
const routing: AdminCategoryRouting = {
  ...{ id: adminCategory.id, name: adminCategory.name, enabled: true },
  ...{ departmentId: department.id, rules: [rule] },
};
const settings: CitySettings = {
  ...{ resolutionHours: 336, reopenWindowHours: 168, complaintsPerDay: 10 },
  ...{ maxPhotos: 5, maxPhotoBytes: 10_485_760, maxVideos: 1, maxVideoBytes: 104_857_600 },
};
const reason: AdminRejectionReason = {
  id: '7a3c1f0e-5d2b-4e6a-9c18-2b4d6f8a0c05',
  name: { uk: 'Повтор', en: 'Duplicate' },
  ...{ enabled: true, version: 1 },
};
const refusal = (status: number, code: string, field?: string, reason = 'INVALID') => ({
  status,
  contentType: 'application/problem+json',
  body: JSON.stringify({
    ...{ type: 'about:blank', title: code, status, code },
    ...(field && { errors: [{ field, reason }] }),
  }),
});
/** Answers of the admin routes that depend on the provider state of the contract. */
const ANSWERS: Readonly<Record<string, UpstreamResponse>> = {
  'an admin is signed in and the name is used': refusal(409, 'CONFLICT', 'name.en', 'REUSED'),
  'an admin is signed in and the category has changed': refusal(409, 'VERSION_CONFLICT'),
  'an admin is signed in and the category was disabled just now': refusal(
    ...([409, 'CONFLICT', 'disabledAt'] as const),
  ),
  'an admin is signed in and the category has complaints': refusal(409, 'CONFLICT', 'complaints'),
  'an admin is signed in and the department name is used': refusal(
    ...([409, 'CONFLICT', 'name.uk', 'REUSED'] as const),
  ),
  'an admin is signed in and the department has changed': refusal(409, 'VERSION_CONFLICT'),
  'an admin is signed in and categories use the department': refusal(409, 'CONFLICT', 'categories'),
  'an admin is signed in and routes lead to the department': refusal(409, 'CONFLICT', 'routes'),
  'an admin is signed in and complaints cannot be checked': refusal(503, 'SERVICE_UNAVAILABLE'),
  'an admin is signed in and the route has changed': refusal(409, 'VERSION_CONFLICT'),
  'an admin is signed in and the unit cannot be chosen': refusal(
    ...([400, 'VALIDATION_FAILED', 'unitId'] as const),
  ),
  'an admin is signed in and the threshold has changed': refusal(409, 'VERSION_CONFLICT'),
  'an admin is signed in and the category is gone': refusal(404, 'NOT_FOUND'),
  'an admin is signed in and the settings have changed': refusal(409, 'VERSION_CONFLICT'),
  'an admin is signed in and a limit is out of range': refusal(
    ...([400, 'VALIDATION_FAILED', 'wanted.maxPhotos'] as const),
  ),
  'an admin is signed in and the city is not published': refusal(404, 'NOT_FOUND'),
  'an admin is signed in and the reason name is used': refusal(
    ...([409, 'CONFLICT', 'name.en', 'REUSED'] as const),
  ),
  'an admin is signed in and the reason is the last enabled one': refusal(
    ...([409, 'CONFLICT', 'enabled'] as const),
  ),
  'an admin is signed in and the reason has changed': refusal(409, 'VERSION_CONFLICT'),
  'an admin is signed in and the reason name is too short': refusal(
    ...([400, 'VALIDATION_FAILED', 'name.en', 'TOO_SHORT'] as const),
  ),
  'an admin is signed in and the reason is gone': refusal(404, 'NOT_FOUND'),
  'an admin is signed in and the route is removed': {
    ...{ status: 200, contentType: 'application/json' },
    body: JSON.stringify({ ...rule, unit: null }),
  },
};
export const CATALOG_STATES = ['an admin is signed in', ...Object.keys(ANSWERS)];
let state = '';
export const setCatalogState = (name: string) => () => {
  state = name;
  return Promise.resolve();
};

function itemAt(path: string) {
  if (path.includes('/rejection-reasons')) return reason;
  if (path.endsWith('/settings')) return settings;
  if (path.endsWith('/routing-rules')) return routing;
  if (path.includes('/routing-rules/')) return rule;
  if (path.endsWith('/units') || path.endsWith('/overdue-threshold')) return unit;
  return path.includes('/departments') ? department : adminCategory;
}

function adminAnswer({ method, path }: ForwardRequest): UpstreamResponse {
  const agreed = ANSWERS[state];
  if (agreed) return agreed;
  if (method === 'DELETE') return { status: 204, contentType: 'application/json', body: '' };
  const item = itemAt(path);
  const isList = method === 'GET' && item !== settings;
  const body = isList ? { items: [item], nextCursor: null } : item;
  return {
    ...{ status: method === 'POST' ? 201 : 200, contentType: 'application/json' },
    body: JSON.stringify(body),
  };
}

/** What catalog-service answers. Its own contract proves that it really does. */
export const catalogStub: CatalogOptions = {
  serviceToken: 'contract',
  upstream: {
    send: (request) => Promise.resolve(adminAnswer(request)),
    get: ({ path }) =>
      Promise.resolve({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(answerTo(path)),
      }),
  },
};
