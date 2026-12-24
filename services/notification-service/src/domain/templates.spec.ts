import type { EmailTemplate, Notice } from '@msrp/contracts/internal';
import { expect, test } from 'vitest';
import { texts, type Locale } from './template-texts.ts';
import { renderEmail } from './templates.ts';

const PRIMARY = 'http://localhost:5173/page#t=id.signature';
const SECONDARY = 'http://localhost:5173/other';
const ONE_TIME: Partial<Record<EmailTemplate, number>> = {
  'email-confirmation': 24,
  'password-reset': 1,
  'staff-access-approved': 72,
  'staff-password-reset': 1,
};
const templates = Object.keys(texts.uk.templates) as EmailTemplate[];
const cases = (['uk', 'en'] as Locale[]).flatMap((locale) =>
  templates.map((template) => [template, locale] as const),
);

function notice(template: EmailTemplate, locale: Locale, extra: Partial<Notice> = {}): Notice {
  const hours = ONE_TIME[template];
  return {
    template,
    locale,
    recipient: 'olena@example.test',
    links: {
      ...(template !== 'staff-request-pending' && { primary: PRIMARY }),
      ...(template === 'account-exists' && { secondary: SECONDARY }),
    },
    ...(hours !== undefined && { linkValidHours: hours }),
    ...extra,
  };
}
const withoutMarkup = (html: string) => html.replace(/<[^>]*>/g, ' ');
const withoutLinks = (text: string) => text.replace(/https?:\S+/g, '');

test('NOT-08: all eight emails of spec 4.8 exist', () => {
  expect(templates).toHaveLength(8);
});

test.each(cases)('AC-NFR-02 NOT-08: %s is fully in %s', (template, locale) => {
  const { subject, text, html } = renderEmail(notice(template, locale));
  const [own, other] =
    locale === 'uk' ? [/\p{Script=Cyrillic}/u, /[a-z]/i] : [/[a-z]/i, /\p{Script=Cyrillic}/u];
  for (const part of [subject, withoutLinks(text), withoutMarkup(html)]) {
    expect(part).toMatch(own);
    expect(part).not.toMatch(other);
  }
  expect(html).toContain(`<html lang="${locale}">`);
});

test.each(cases)('AC-78 NOT-06: %s in %s has its links and no address', (template, locale) => {
  const input = notice(template, locale);
  const { text, html } = renderEmail(input);
  const links = Object.values(input.links);
  expect(text.match(/https?:\S+/g) ?? []).toEqual(links);
  expect([...html.matchAll(/href="([^"]*)"/g)].map(([, url]) => url)).toEqual(links);
  for (const [, label] of html.matchAll(/<a [^>]*>([^<]*)<\/a>/g))
    expect(label).toMatch(/\p{L}{4}/u);
  expect(text + html).not.toContain(input.recipient);
});

test.each([
  ['uk', 1, 'протягом 1 години '],
  ['uk', 24, 'протягом 24 годин '],
  ['uk', 72, 'протягом 72 годин '],
  ['en', 1, 'for 1 hour '],
  ['en', 72, 'for 72 hours '],
] as const)('DF-06: in %s a link valid for %i h says so', (locale, linkValidHours, expected) => {
  const { text, html } = renderEmail(notice('staff-password-reset', locale, { linkValidHours }));
  expect(text).toContain(expected);
  expect(html).toContain(expected);
});

test('AC-36 NOT-05: the rejection has the reason, escaped in HTML', () => {
  const reason = 'Unknown <b>person</b> & "co"\r\nsecond line';
  const { text, html } = renderEmail(notice('staff-access-rejected', 'en', { reason }));
  expect(text).toContain('Reason: Unknown <b>person</b> & "co"\nsecond line');
  expect(html).toContain(
    'Reason: Unknown &lt;b&gt;person&lt;/b&gt; &amp; &quot;co&quot;<br>second line',
  );
});

test('a link cannot leave its attribute', () => {
  const primary = `${PRIMARY}"><script>'`;
  const { html } = renderEmail(notice('staff-account-exists', 'en', { links: { primary } }));
  expect(html).not.toContain('<script>');
  expect(html).toContain('&quot;&gt;&lt;script&gt;&#39;"');
});

test.each<[string, Notice]>([
  ['the link', notice('email-confirmation', 'uk', { links: {} })],
  ['the second link', notice('account-exists', 'uk', { links: { primary: PRIMARY } })],
  ['the validity period', { ...notice('account-exists', 'uk'), template: 'password-reset' }],
])('an email without %s is not rendered', (_name, incomplete) => {
  expect(() => renderEmail(incomplete)).toThrow('INCOMPLETE_NOTICE');
});
