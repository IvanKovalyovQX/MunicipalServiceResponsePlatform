import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Ajv2020, type ValidateFunction } from 'ajv/dist/2020.js';
import { parse } from 'yaml';

const file = fileURLToPath(import.meta.resolve('@msrp/contracts/openapi.yaml'));
const ajv = new Ajv2020({ strict: false, allErrors: true, validateFormats: false });
ajv.addSchema({ ...(parse(readFileSync(file, 'utf8')) as object), $id: 'api' });
const validators = new Map<string, ValidateFunction>();

/** Every answer of a test is compared with the closed schemas of the contract (AC-NFR-02). */
export function expectSchema(name: string, body: unknown): void {
  const known = validators.get(name);
  const validate = known ?? ajv.compile({ $ref: `api#/components/schemas/${name}` });
  validators.set(name, validate);
  if (!validate(body)) throw new Error(`${name}: ${ajv.errorsText(validate.errors)}`);
}
