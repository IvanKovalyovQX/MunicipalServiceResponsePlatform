import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Ajv2020, type ValidateFunction } from 'ajv/dist/2020.js';
import { parse } from 'yaml';

const file = fileURLToPath(import.meta.resolve('@msrp/contracts/internal.yaml'));
const ajv = new Ajv2020({ strict: false, allErrors: true, validateFormats: false });
ajv.addSchema({ ...(parse(readFileSync(file, 'utf8')) as object), $id: 'internal' });
const validators = new Map<string, ValidateFunction>();

/** complaint-service does not exist yet, so its contract is checked on every answer instead. */
export function expectInternal(name: 'MediaFactsList' | 'MediaLinksList', body: unknown): void {
  const known = validators.get(name);
  const validate = known ?? ajv.compile({ $ref: `internal#/components/schemas/${name}` });
  validators.set(name, validate);
  if (!validate(body)) throw new Error(`${name}: ${ajv.errorsText(validate.errors)}`);
}
