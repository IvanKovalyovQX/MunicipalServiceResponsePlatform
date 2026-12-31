import type {
  ChangeCategory,
  ChangeCitySettings,
  ChangeDepartment,
  ChangeOverdueThreshold,
  ChangeRejectionReason,
  ChangeRoutingRule,
  CitySettings,
  FieldError,
  LocalizedText,
} from '@msrp/contracts';
import { SETTING_FIELDS } from '@msrp/contracts/city-settings';
import { OVERDUE_THRESHOLD_RANGE } from '@msrp/contracts/overdue-threshold';
import { isUuid, parseUuid } from '@msrp/service-kit';
import { badRequest, invalid, invalidFields } from '../application/problems.ts';
import {
  LANGUAGES,
  normaliseText,
  textProblem,
  type TEXT_LIMITS,
} from '../domain/category-texts.ts';

/** From the path. */
export const idOf = (name: string, value: string) => parseUuid(name, value).toLowerCase();

const MAX_VERSION = 2_147_483_646;
const TEXTS = ['name', 'examples', 'departmentId'];

type Fields = Record<string, unknown>;
const isObject = (value: unknown): value is Fields =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Everything that is wrong with one request, so that the form can show all of it at once. */
class Checks {
  readonly errors: FieldError[] = [];

  fail(field: string, reason: FieldError['reason'] = 'INVALID'): void {
    this.errors.push({ field, reason });
  }

  text(kind: keyof typeof TEXT_LIMITS, value: unknown): LocalizedText {
    const text = { uk: '', en: '' };
    const given = isObject(value) ? value : {};
    const isWrong = value !== undefined && !isObject(value);
    if (Object.keys(given).some((key) => !LANGUAGES.some((it) => it === key))) this.fail(kind);
    for (const language of LANGUAGES) {
      const field = `${kind}.${language}`;
      const found = given[language];
      if (isWrong || (found !== undefined && typeof found !== 'string')) {
        this.fail(field);
        continue;
      }
      text[language] = normaliseText(found ?? '');
      const problem = textProblem(text[language], kind);
      if (problem) this.fail(field, problem);
    }
    return text;
  }

  enabled(value: unknown): void {
    if (value === undefined) this.fail('enabled', 'REQUIRED');
    else if (typeof value !== 'boolean') this.fail('enabled');
  }

  version(value: unknown): void {
    if (value === undefined) this.fail('version', 'REQUIRED');
    else if (!isVersion(value)) this.fail('version');
  }

  percent(field: string, value: unknown): number {
    if (value === undefined) this.fail(field, 'REQUIRED');
    else if (!isThreshold(value)) this.fail(field);
    return value as number;
  }

  settings(name: string, value: unknown): CitySettings {
    if (value === undefined) this.fail(name, 'REQUIRED');
    else if (!isObject(value)) this.fail(name);
    else {
      const fields = readFields(value, SETTING_FIELDS);
      for (const field of SETTING_FIELDS) {
        if (fields[field] === undefined) this.fail(`${name}.${field}`, 'REQUIRED');
        else if (!isStoredNumber(fields[field])) this.fail(`${name}.${field}`);
      }
    }
    return value as CitySettings;
  }

  id(field: string, value: unknown): string {
    if (value === undefined || value === '') this.fail(field, 'REQUIRED');
    else if (!isUuid(value)) this.fail(field);
    else return value.toLowerCase();
    return '';
  }
}

/** A JSON object with no other fields than these. */
function readFields(body: unknown, names: readonly string[]): Fields {
  if (!isObject(body)) throw badRequest('A JSON object is needed');
  if (Object.keys(body).some((name) => !names.includes(name))) {
    throw badRequest(`Only ${names.join(', ')} are accepted`);
  }
  return body;
}

function readContent({ name, examples, departmentId }: Fields, checks: Checks) {
  const content = {
    name: checks.text('name', name),
    examples: checks.text('examples', examples),
    departmentId: checks.id('departmentId', departmentId),
  };
  if (checks.errors.length > 0) throw invalidFields(checks.errors);
  return content;
}

export const readNewCategory = (body: unknown) =>
  readContent(readFields(body, TEXTS), new Checks());

export function readChange(body: unknown): ChangeCategory {
  const fields = readFields(body, [...TEXTS, 'version', 'enabled']);
  const { version, enabled } = fields;
  const checks = new Checks();
  checks.version(version);
  checks.enabled(enabled);
  const content = readContent(fields, checks);
  return { ...content, version: version as number, enabled: enabled as boolean };
}

function readName({ name }: Fields, checks: Checks): LocalizedText {
  const text = checks.text('name', name);
  if (checks.errors.length > 0) throw invalidFields(checks.errors);
  return text;
}

const readNewName = (body: unknown) => readName(readFields(body, ['name']), new Checks());
export const readNewDepartment = readNewName;
export const readNewReason = readNewName;

export function readDepartmentChange(body: unknown): ChangeDepartment {
  const fields = readFields(body, ['name', 'version']);
  const checks = new Checks();
  checks.version(fields.version);
  return { name: readName(fields, checks), version: fields.version as number };
}

export function readReasonChange(body: unknown): ChangeRejectionReason {
  const fields = readFields(body, ['name', 'version', 'enabled']);
  const { version, enabled } = fields;
  const checks = new Checks();
  checks.version(version);
  checks.enabled(enabled);
  const name = readName(fields, checks);
  return { name, version: version as number, enabled: enabled as boolean };
}

/** Null means no unit, so a field that is left out is refused. */
export function readRouteChange(body: unknown): ChangeRoutingRule {
  const { seenUnitId, unitId } = readFields(body, ['seenUnitId', 'unitId']);
  const checks = new Checks();
  const read = (field: string, value: unknown) => (value === null ? null : checks.id(field, value));
  const change = { seenUnitId: read('seenUnitId', seenUnitId), unitId: read('unitId', unitId) };
  if (checks.errors.length > 0) throw invalidFields(checks.errors);
  return change;
}

export function readThresholdChange(body: unknown): ChangeOverdueThreshold {
  const { seenPercent, percent } = readFields(body, ['seenPercent', 'percent']);
  const checks = new Checks();
  const change = {
    seenPercent: checks.percent('seenPercent', seenPercent),
    percent: checks.percent('percent', percent),
  };
  if (checks.errors.length > 0) throw invalidFields(checks.errors);
  return change;
}

/** The shape only. Whether an admin may choose a value depends on what is stored. */
export function readSettingsChange(body: unknown): ChangeCitySettings {
  const { seen, wanted } = readFields(body, ['seen', 'wanted']);
  const checks = new Checks();
  const change = {
    seen: checks.settings('seen', seen),
    wanted: checks.settings('wanted', wanted),
  };
  if (checks.errors.length > 0) throw invalidFields(checks.errors);
  return change;
}

const isThreshold = (value: unknown): value is number =>
  typeof value === 'number' &&
  Number.isInteger(value) &&
  value >= OVERDUE_THRESHOLD_RANGE.min &&
  value <= OVERDUE_THRESHOLD_RANGE.max;

const MAX_STORED = 2_147_483_647;
const isStoredNumber = (value: unknown): boolean =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= MAX_STORED;

const isVersion = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= MAX_VERSION;

/** From the query of a deletion, where it is a text. */
export function readSeenVersion(query: Fields): number {
  const { version, ...rest } = query;
  if (Object.keys(rest).length > 0) throw badRequest('Unknown query parameter');
  if (version === undefined) throw invalid('version', 'REQUIRED');
  const isDecimal = typeof version === 'string' && /^\d{1,10}$/.test(version);
  if (!isDecimal || !isVersion(Number(version))) throw invalid('version');
  return Number(version);
}
