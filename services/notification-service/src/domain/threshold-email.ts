import type { DomainEvent } from '@msrp/contracts/events';
import { formatShare } from '@msrp/contracts/statistics';
import { check, isName, isRecord, UUID } from './complaint-notice.ts';
import { oneLine } from './complaint-templates.ts';
import { DeliveryError } from './delivery-error.ts';
import { texts, type Locale } from './template-texts.ts';
import { layOut, type RenderedEmail } from './templates.ts';
import { thresholdTexts } from './threshold-texts.ts';

/** A unit that went above its overdue threshold. Holds IDs and figures only. */
export interface ThresholdNotice {
  readonly eventId: string;
  readonly correlationId: string;
  readonly cityId: string;
  readonly unitId: string;
  readonly active: number;
  readonly overdue: number;
  readonly thresholdPercent: number;
  readonly attempts: number;
  /** When the event arrived here. Retrying ends 24 hours later. */
  readonly createdAt: Date;
}

/** One email to one controller about a notice, with attempts of its own. */
export interface ThresholdDelivery extends ThresholdNotice {
  /** Also the Message-ID, the same for every attempt. */
  readonly id: string;
  readonly staffId: string;
}

/** In both languages, as catalog-service gives it: "department, district". */
export type UnitName = Readonly<Record<Locale, string>>;

/** What the event asks to tell, or null for an event of another kind. */
export function thresholdNoticeFor(
  event: DomainEvent,
): Omit<ThresholdNotice, 'eventId' | 'correlationId' | 'attempts' | 'createdAt'> | null {
  if (event.type !== 'threshold.exceeded.v1') return null;
  const { cityId, unitId, active, overdue, thresholdPercent } = event.data;
  return { cityId, unitId, active, overdue, thresholdPercent };
}

export function parseControllers(value: unknown): string[] {
  const code = 'INVALID_RECIPIENTS';
  check(isRecord(value) && Array.isArray(value.staffIds), code);
  const ids = (value.staffIds as unknown[]).map((id) => {
    check(typeof id === 'string' && UUID.test(id), code);
    return id;
  });
  return [...new Set(ids)];
}

/** A unit without a name is an error: an email never holds an ID in its place. */
export function parseUnitName(value: unknown, unitId: string): UnitName {
  const code = 'INVALID_UNITS';
  check(isRecord(value) && Array.isArray(value.items), code);
  const unit = (value.items as unknown[]).find((item) => isRecord(item) && item.id === unitId);
  if (!isRecord(unit)) throw new DeliveryError('UNKNOWN_UNIT');
  check(isName(unit.name), code);
  const name = { uk: oneLine(unit.name.uk), en: oneLine(unit.name.en) };
  check(isName(name), code);
  return name;
}

export interface ThresholdMessage extends Pick<
  ThresholdNotice,
  'active' | 'overdue' | 'thresholdPercent'
> {
  readonly unit: UnitName;
  readonly locale: Locale;
  readonly servicePortalUrl: string;
}

/** The email in the recipient's language (spec 4.4). */
export function renderThresholdEmail(message: ThresholdMessage): RenderedEmail {
  const { active, overdue, thresholdPercent, locale, servicePortalUrl } = message;
  const { subject, intro, lines, link, closing } = thresholdTexts[locale];
  const unit = oneLine(message.unit[locale]);
  const share = formatShare({ part: overdue, whole: active }, locale);
  const details = [
    ...[`${lines.unit}: ${unit}`, `${lines.share}: ${share}`],
    `${lines.threshold}: ${thresholdPercent}%`,
  ];
  return layOut(locale, `${subject}: ${unit}`, {
    before: [intro, details.join('\n')],
    links: [{ label: link, url: new URL('/statistics', servicePortalUrl).href }],
    after: [...closing, texts[locale].appName],
  });
}
