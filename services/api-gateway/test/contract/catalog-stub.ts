import type { CategoryPage, RejectionReasons, UnitPage } from '@msrp/contracts';
import type { CatalogOptions } from '../../src/catalog.controller.ts';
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

/** What catalog-service answers. Its own contract proves that it really does. */
export const catalogStub: CatalogOptions = {
  serviceToken: 'contract',
  upstream: {
    get: ({ path }) =>
      Promise.resolve({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(answerTo(path)),
      }),
  },
};
