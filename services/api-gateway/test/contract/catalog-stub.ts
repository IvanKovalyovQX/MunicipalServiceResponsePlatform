import type {
  AdminCategory,
  AdminDepartment,
  CategoryPage,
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
const refusal = (status: number, code: string, field?: string, reason = 'INVALID') => ({
  status,
  contentType: 'application/problem+json',
  body: JSON.stringify({
    ...{ type: 'about:blank', title: code, status, code },
    ...(field && { errors: [{ field, reason }] }),
  }),
});
/** Answers of the admin routes that depend on the provider state of the contract. */
const REFUSALS: Readonly<Record<string, UpstreamResponse>> = {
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
};
export const CATALOG_STATES = ['an admin is signed in', ...Object.keys(REFUSALS)];
let state = '';
export const setCatalogState = (name: string) => () => {
  state = name;
  return Promise.resolve();
};

function adminAnswer({ method, path }: ForwardRequest): UpstreamResponse {
  const refused = REFUSALS[state];
  if (refused) return refused;
  if (method === 'DELETE') return { status: 204, contentType: 'application/json', body: '' };
  const item = path.includes('/departments') ? department : adminCategory;
  const body = method === 'GET' ? { items: [item], nextCursor: null } : item;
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
