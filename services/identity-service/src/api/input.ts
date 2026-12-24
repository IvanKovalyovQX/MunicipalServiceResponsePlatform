import type { FieldError } from '@msrp/contracts';
import { isUuid } from '@msrp/service-kit';
import { invalidFields } from '../application/problems.ts';

/**
 * Reads an untrusted JSON body field by field and reports every wrong field at once.
 * `tsx` emits no decorator metadata, so class-based validation is not available.
 */
export class BodyReader {
  private readonly fields: Record<string, unknown>;
  private readonly errors: FieldError[] = [];

  constructor(body: unknown) {
    const isObject = typeof body === 'object' && body !== null && !Array.isArray(body);
    this.fields = isObject ? (body as Record<string, unknown>) : {};
  }

  string(field: string, maxLength = 1_000): string {
    const value = this.fields[field];
    if (value === undefined || value === null || value === '') return this.fail(field, 'REQUIRED');
    if (typeof value !== 'string') return this.fail(field, 'INVALID');
    return value.length > maxLength ? this.fail(field, 'TOO_LONG') : value;
  }

  optionalString(field: string, maxLength?: number): string | undefined {
    const value = this.fields[field];
    return value === undefined || value === null ? undefined : this.string(field, maxLength);
  }

  oneOf<T extends string>(field: string, allowed: readonly T[]): T {
    const value = this.string(field);
    const found = allowed.find((option) => option === value);
    if (found === undefined && value !== '') this.fail(field, 'INVALID');
    return found ?? (allowed[0] as T);
  }

  uuid(field: string): string {
    const value = this.string(field);
    if (value !== '' && !isUuid(value)) this.fail(field, 'INVALID');
    return value.toLowerCase();
  }

  uuids(field: string): string[] {
    const value = this.fields[field];
    if (!Array.isArray(value) || value.length > 200 || !value.every(isUuid)) {
      this.fail(field, 'INVALID');
      return [];
    }
    return value.map((id) => id.toLowerCase());
  }

  has(field: string): boolean {
    return this.fields[field] !== undefined && this.fields[field] !== null;
  }

  /** Call after reading: throws if any field was wrong. */
  done<T>(result: T): T {
    if (this.errors.length > 0) throw invalidFields(this.errors);
    return result;
  }

  private fail(field: string, reason: FieldError['reason']): string {
    if (!this.errors.some((error) => error.field === field)) this.errors.push({ field, reason });
    return '';
  }
}

export const LOCALES = ['uk', 'en'] as const;
export const readEmail = (body: unknown) => {
  const reader = new BodyReader(body);
  return reader.done(reader.string('email'));
};
export const readLocale = (body: unknown) => {
  const reader = new BodyReader(body);
  return reader.done(reader.oneOf('locale', LOCALES));
};
export const readTokenPassword = (body: unknown) => {
  const reader = new BodyReader(body);
  return reader.done({ token: reader.string('token'), password: reader.string('password') });
};
export const readCredentials = (body: unknown) => {
  const reader = new BodyReader(body);
  return reader.done({ email: reader.string('email'), password: reader.string('password') });
};
