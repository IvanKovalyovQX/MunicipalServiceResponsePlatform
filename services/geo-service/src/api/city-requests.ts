import type { FieldError, LocalizedText } from '@msrp/contracts';
import { badRequest, invalidFields } from '../application/problems.ts';
import { isTimeZone, type NewCity, type WantedCity } from '../domain/city-change.ts';
import { LANGUAGES, nameProblem, normaliseName, type Language } from '../domain/city-texts.ts';
import { isDistrictLevel, relationOf, type MapSource } from '../domain/map-source.ts';

const NEW_FIELDS = ['name', 'timezone', 'defaultLanguage', 'source'];
const FIELDS = ['version', 'enabled', ...NEW_FIELDS];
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

function readSource(value: unknown, fail: Fail): MapSource {
  const given = isObject(value) ? value : {};
  const isWrong = value !== undefined && !isObject(value);
  if (Object.keys(given).some((key) => key !== 'boundary' && key !== 'districtLevel')) {
    fail('source');
  }
  const { boundary, districtLevel } = given;
  const relation = typeof boundary === 'string' ? relationOf(boundary) : 'INVALID';
  if (boundary === undefined && !isWrong) fail('source.boundary', 'REQUIRED');
  else if (typeof relation !== 'number') fail('source.boundary', relation);
  if (districtLevel === undefined && !isWrong) fail('source.districtLevel', 'REQUIRED');
  else if (!isDistrictLevel(districtLevel)) fail('source.districtLevel');
  return { relationId: Number(relation), districtLevel: Number(districtLevel) };
}

const toLanguage = (value: unknown): Language | undefined => LANGUAGES.find((it) => it === value);

function readObject(body: unknown, fields: readonly string[]) {
  if (!isObject(body)) throw badRequest('A JSON object is needed');
  if (Object.keys(body).some((name) => !fields.includes(name))) {
    throw badRequest(`Only ${fields.join(', ')} are accepted`);
  }
  const errors: FieldError[] = [];
  const fail: Fail = (field, reason = 'INVALID') => errors.push({ field, reason });
  const check = (field: string, isRight: (value: unknown) => boolean) => {
    if (body[field] === undefined) fail(field, 'REQUIRED');
    else if (!isRight(body[field])) fail(field);
  };
  return { body, errors, fail, check };
}

/** ADM-01: a new city, with everything that is wrong. */
export function readNewCity(given: unknown): NewCity {
  const { body, errors, fail, check } = readObject(given, NEW_FIELDS);
  const name = readName(body.name, fail);
  check('timezone', (value) => typeof value === 'string' && isTimeZone(value));
  check('defaultLanguage', (value) => toLanguage(value) !== undefined);
  const source = readSource(body.source, fail);
  const defaultLanguage = toLanguage(body.defaultLanguage);
  if (errors.length > 0 || !defaultLanguage) throw invalidFields(errors);
  return { name, timezone: String(body.timezone), defaultLanguage, source };
}

/**
 * The shape and the names, with everything that is wrong, so that the form can show all of it at
 * once. Whether the city may have this time zone depends on what is stored.
 */
export function readCityChange(
  given: unknown,
): Omit<WantedCity, 'defaultLanguage'> & { readonly defaultLanguage?: Language } {
  const { body, errors, fail, check } = readObject(given, FIELDS);
  check('version', isVersion);
  const name = readName(body.name, fail);
  check('timezone', (value) => typeof value === 'string' && value !== '');
  check('enabled', (value) => typeof value === 'boolean');
  // Absent in the requests of an older panel. Null is not absent.
  const { defaultLanguage } = body;
  const language = toLanguage(defaultLanguage);
  if (defaultLanguage !== undefined && !language) fail('defaultLanguage');
  const source = body.source === undefined ? undefined : readSource(body.source, fail);
  if (errors.length > 0) throw invalidFields(errors);
  const { version, timezone, enabled } = body as unknown as WantedCity;
  return {
    ...{ version, name, timezone, enabled },
    ...(language && { defaultLanguage: language }),
    ...(source && { source }),
  };
}
