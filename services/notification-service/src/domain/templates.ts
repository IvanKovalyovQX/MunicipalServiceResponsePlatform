import type { EmailTemplate, Notice } from '@msrp/contracts/internal';
import { DeliveryError } from './delivery-error.ts';
import { texts, type Locale } from './template-texts.ts';

export interface RenderedEmail {
  readonly subject: string;
  readonly text: string;
  readonly html: string;
}

export interface Link {
  readonly label: string;
  readonly url: string;
}

export const isEmailTemplate = (value: unknown): value is EmailTemplate =>
  typeof value === 'string' && Object.hasOwn(texts.uk.templates, value);

const ENTITIES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};
const escape = (value: string) => value.replace(/[&<>"']/g, (char) => ENTITIES[char] ?? '');
const paragraph = (value: string) => `<p>${escape(value).replaceAll('\n', '<br>')}</p>`;

function requireLink(label: string | undefined, url: string | undefined): Link[] {
  if (label === undefined) return [];
  if (url === undefined) throw new DeliveryError('INCOMPLETE_NOTICE');
  return [{ label, url }];
}

/** The parts of an email in their order, each a paragraph, as plain text and HTML. */
export function layOut(
  locale: Locale,
  subject: string,
  {
    before,
    links,
    after,
  }: {
    readonly before: readonly string[];
    readonly links: readonly Link[];
    readonly after: readonly string[];
  },
): RenderedEmail {
  const text = [...before, ...links.map(({ label, url }) => `${label}:\n${url}`), ...after];
  const html = [
    ...before.map(paragraph),
    ...links.map(({ label, url }) => `<p><a href="${escape(url)}">${escape(label)}</a></p>`),
    ...after.map(paragraph),
  ];
  return {
    subject,
    text: `${text.join('\n\n')}\n`,
    html: `<!doctype html>
<html lang="${locale}">
<head><meta charset="utf-8"><title>${escape(subject)}</title></head>
<body>
${html.join('\n')}
</body>
</html>
`,
  };
}

/** The email in the recipient's language, as plain text and HTML. */
export function renderEmail(notice: Notice): RenderedEmail {
  const { appName, reason: reasonLabel, validity, templates } = texts[notice.locale];
  const { subject, intro, primary, secondary, oneTime, closing } = templates[notice.template];
  if (oneTime && notice.linkValidHours === undefined) throw new DeliveryError('INCOMPLETE_NOTICE');

  const links = [
    ...requireLink(primary, notice.links.primary),
    ...requireLink(secondary, notice.links.secondary),
  ];
  const reason = notice.reason?.replace(/\r\n?/g, '\n').trim();
  const before = [
    ...intro,
    ...(reason && notice.template === 'staff-access-rejected' ? [`${reasonLabel}: ${reason}`] : []),
  ];
  const after = [
    ...(oneTime && notice.linkValidHours ? [validity(notice.linkValidHours)] : []),
    ...(closing ? [closing] : []),
    appName,
  ];

  return layOut(notice.locale, subject, { before, links, after });
}
