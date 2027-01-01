import type { ChangeCity, FieldError, LocalizedText } from '@msrp/contracts';
import { badRequest, invalidFields } from '../application/problems.ts';
import { LANGUAGES, nameProblem, normaliseName } from '../domain/city-texts.ts';

const FIELDS = ['version', 'name', 'timezone', 'enabled', 'defaultLanguage'];
const MAX_VERSION = 2_147_483_646;

type Fields = Record<string, unknown>;
const isObject = (value: unknown): value is Fields =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isVersion = (value: unknown) =>
  typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= MAX_VERSION;

type Fail = (field: string, reason?: FieldError['reason']) => void;

function readName(value: unknown, fail: Fail): LocalizedText {
  const name = { uk: '', en: '' };
  const given = isObject(value) ? value : {};
  const isWrong = value !== undefined && !isObject(value);
  if (Object.keys(given).some((key) => !LANGUAGES.some((it) => it === key))) fail('name');
  for (const language of LANGUAGES) {
    const field = `name.${language}`;
    const found = given[language];
    if (isWrong || (found !== undefined && typeof found !== 'string')) {
      fail(field);
      continue;
    }
    name[language] = normaliseName(found ?? '');
    const problem = nameProblem(name[language]);
    if (problem) fail(field, problem);
  }
  return name;
}

/**
 * The shape and the names, with everything that is wrong, so that the form can show all of it at
 * once. Whether the city may have this time zone depends on what is stored.
 */
export function readCityChange(body: unknown): ChangeCity {
  if (!isObject(body)) throw badRequest('A JSON object is needed');
  if (Object.keys(body).some((name) => !FIELDS.includes(name))) {
    throw badRequest(`Only ${FIELDS.join(', ')} are accepted`);
  }
  const errors: FieldError[] = [];
  const fail: Fail = (field, reason = 'INVALID') => errors.push({ field, reason });
  const check = (field: string, isRight: (value: unknown) => boolean) => {
    if (body[field] === undefined) fail(field, 'REQUIRED');
    else if (!isRight(body[field])) fail(field);
  };
  check('version', isVersion);
  const name = readName(body.name, fail);
  check('timezone', (value) => typeof value === 'string' && value !== '');
  check('enabled', (value) => typeof value === 'boolean');
  // Absent in the requests of an older panel. Null is not absent.
  const { defaultLanguage } = body;
  if (defaultLanguage !== undefined && !LANGUAGES.some((it) => it === defaultLanguage)) {
    fail('defaultLanguage');
  }
  if (errors.length > 0) throw invalidFields(errors);
  const { version, timezone, enabled } = body as unknown as ChangeCity;
  const language = LANGUAGES.find((it) => it === defaultLanguage);
  return { version, name, timezone, enabled, ...(language && { defaultLanguage: language }) };
}
