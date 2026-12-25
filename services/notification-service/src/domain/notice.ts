import type { Notice } from '@msrp/contracts/internal';
import { DeliveryError } from './delivery-error.ts';
import { isEmailTemplate } from './templates.ts';

// One plain address: no spaces or line breaks, and none of the characters that separate a list.
export const ADDRESS = /^[^\s\p{Cc}@,;:<>()[\]"\\]+@[^\s\p{Cc}@,;:<>()[\]"\\]+$/u;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function check(valid: boolean): asserts valid {
  if (!valid) throw new DeliveryError('INVALID_NOTICE');
}

function readLink(value: unknown, origins: readonly string[]): string | undefined {
  if (value === undefined) return undefined;
  check(
    typeof value === 'string' && URL.canParse(value) && origins.includes(new URL(value).origin),
  );
  return value;
}

/**
 * Checks an answer of identity-service before it becomes an email. Links may lead only to the
 * citizen application and the portal (AC-78). Unknown fields are ignored.
 */
export function parseNotice(value: unknown, origins: readonly string[]): Notice {
  check(isRecord(value) && isRecord(value.links));
  const { template, recipient, locale, linkValidHours, reason } = value;
  check(isEmailTemplate(template));
  check(typeof recipient === 'string' && ADDRESS.test(recipient));
  check(locale === 'uk' || locale === 'en');
  check(
    linkValidHours === undefined ||
      (Number.isInteger(linkValidHours) && Number(linkValidHours) > 0),
  );
  check(reason === undefined || typeof reason === 'string');
  const primary = readLink(value.links.primary, origins);
  const secondary = readLink(value.links.secondary, origins);
  return {
    template,
    recipient,
    locale,
    links: { ...(primary && { primary }), ...(secondary && { secondary }) },
    ...(linkValidHours !== undefined && { linkValidHours: Number(linkValidHours) }),
    ...(reason !== undefined && { reason }),
  };
}
