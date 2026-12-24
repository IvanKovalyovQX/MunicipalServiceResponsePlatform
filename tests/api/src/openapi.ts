import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { components } from '@msrp/contracts/schema';
import { expect } from '@playwright/test';
import { Ajv2020 } from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import { parse } from 'yaml';

type Schemas = components['schemas'];

const file = fileURLToPath(import.meta.resolve('@msrp/contracts/openapi.yaml'));
export const document = parse(readFileSync(file, 'utf8')) as {
  paths: Record<string, Record<string, { security?: object[] }>>;
};
const ajv = new Ajv2020({ strict: false, allErrors: true });
addFormats(ajv);
ajv.addSchema({ ...document, $id: 'api' });

/** Checks a response body against the OpenAPI schema and returns it typed. */
export function expectSchema<Name extends keyof Schemas>(name: Name, body: unknown): Schemas[Name] {
  const validate = ajv.compile({ $ref: `api#/components/schemas/${name}` });
  expect(validate(body), ajv.errorsText(validate.errors)).toBe(true);
  return body as Schemas[Name];
}
