import type { ComplaintEmail, ComplaintResult } from '@msrp/contracts/internal';
import { templateFor } from './complaint-notice.ts';
import { complaintTexts, detailLines, type DetailLine } from './complaint-texts.ts';
import { DeliveryError } from './delivery-error.ts';
import { layOut, type RenderedEmail } from './templates.ts';
import { texts, type Locale } from './template-texts.ts';

export interface ComplaintMessage {
  readonly complaintId: string;
  readonly kind: ComplaintResult;
  readonly content: ComplaintEmail;
  readonly locale: Locale;
  readonly citizenWebUrl: string;
}

/** Names come from maps and lists: a line break in one must not look like another line. */
export const oneLine = (value: string) => value.replace(/[\s\p{Cc}]+/gu, ' ').trim();

/** D-03: only the author's own page always opens for the author, and only for them. */
function linkTo({ complaintId, content, citizenWebUrl }: ComplaintMessage): string {
  const page = content.role === 'AUTHOR' ? 'my-complaints' : 'complaints';
  return new URL(`/${page}/${complaintId}`, citizenWebUrl).href;
}

/** The email about a result of a complaint, in the recipient's language (spec 4.5). */
export function renderComplaintEmail(message: ComplaintMessage): RenderedEmail {
  const { content, kind, locale } = message;
  const { dates, lines, templates } = complaintTexts[locale];
  const template = templateFor(kind, content.role);
  const { subject, intro, link, closing } = templates[template];

  const day = (time: string | undefined) =>
    time &&
    // Some versions of the language data put a space here that does not break.
    oneLine(
      new Intl.DateTimeFormat(dates, { dateStyle: 'long', timeZone: content.timeZone }).format(
        new Date(time),
      ),
    );
  const { object } = content;
  const values: Record<DetailLine, string | undefined> = {
    number: content.number?.toString(),
    category: content.category[locale],
    object:
      object && [object.title, object.detail].flatMap((name) => name?.[locale] || []).join(', '),
    submitted: day(content.submittedAt),
    resolved: day(content.closedAt),
    rejected: day(content.rejectedAt),
    reason: content.reason?.[locale],
  };
  const details = detailLines[template].map((line) => {
    const value = values[line];
    if (value === undefined) throw new DeliveryError('INVALID_CONTENT');
    return `${lines[line]}: ${oneLine(value)}`;
  });
  return layOut(locale, subject.replace('{number}', values.number ?? ''), {
    before: [intro, details.join('\n')],
    links: [{ label: link, url: linkTo(message) }],
    after: [...closing, texts[locale].appName],
  });
}
