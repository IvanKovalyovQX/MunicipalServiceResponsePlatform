import type { ComplaintEmail, ComplaintResult } from '@msrp/contracts/internal';
import { expect, test } from 'vitest';
import { renderComplaintEmail } from './complaint-templates.ts';
import type { Locale } from './template-texts.ts';

const ID = '3f0c8f1e-7d3c-4a51-8a43-0f7c2e1d9b10';
const OWN = `http://localhost:5173/my-complaints/${ID}`;
const PUBLIC = `http://localhost:5173/complaints/${ID}`;

function content(kind: ComplaintResult, role: ComplaintEmail['role']): ComplaintEmail {
  const isAuthor = role === 'AUTHOR';
  return {
    role,
    category: { uk: 'Дорожнє покриття', en: 'Road surfacing' },
    // Already 25 December in Kyiv.
    submittedAt: '2026-12-24T22:30:00Z',
    timeZone: 'Europe/Kyiv',
    ...(isAuthor && { number: 1207 }),
    ...((isAuthor || kind !== 'rejected') && {
      object: {
        title: { uk: 'Тестова вулиця, 1', en: '1 Test Street' },
        detail: { uk: 'під’їзд 2', en: 'entrance 2' },
      },
    }),
    ...(kind === 'closed' && { closedAt: '2026-12-31T22:30:00Z' }),
    ...(kind === 'rejected' && {
      rejectedAt: '2026-12-31T22:30:00Z',
      reason: { uk: 'Спам', en: 'Spam' },
    }),
  };
}
const render = (
  kind: ComplaintResult,
  role: ComplaintEmail['role'],
  locale: Locale,
  over: Partial<ComplaintEmail> = {},
) =>
  renderComplaintEmail({
    ...{ complaintId: ID, kind, locale, citizenWebUrl: 'http://localhost:5173' },
    content: { ...content(kind, role), ...over },
  });

const following = {
  uk: 'Ви отримали цей лист, бо стежите за цим зверненням. Припинити це можна на сторінці звернення.',
  en: 'You receive this because you follow this complaint. You can stop on its page.',
};
const UK = {
  number: 'Номер звернення: 1207',
  category: 'Категорія: Дорожнє покриття',
  object: 'Об’єкт: Тестова вулиця, 1, під’їзд 2',
  submitted: 'Подано: 25 грудня 2026 р.',
};
const EN = {
  number: 'Complaint number: 1207',
  category: 'Category: Road surfacing',
  object: 'Object: 1 Test Street, entrance 2',
  submitted: 'Submitted: 25 December 2026',
};
type Case = [ComplaintResult, ComplaintEmail['role'], Locale, string, string[]];

/** Written out from the tables of spec 4.5. Each entry is one paragraph. */
const cases: Case[] = [
  [
    ...(['received', 'AUTHOR', 'uk', 'Ваше звернення № 1207 отримано'] as const),
    [
      'Ми отримали ваше звернення.',
      [UK.number, UK.category, UK.object, UK.submitted].join('\n'),
      `Відкрити ваше звернення:\n${OWN}`,
      'Ми повідомимо вам про результат листом.',
      'Міські звернення',
    ],
  ],
  [
    ...(['received', 'AUTHOR', 'en', 'Your complaint No. 1207 was received'] as const),
    [
      'We have received your complaint.',
      [EN.number, EN.category, EN.object, EN.submitted].join('\n'),
      `Open your complaint:\n${OWN}`,
      'We will email you about the outcome.',
      'City complaints',
    ],
  ],
  [
    ...(['closed', 'AUTHOR', 'uk', 'Ваше звернення № 1207 вирішено'] as const),
    [
      'Ваше звернення вирішено.',
      [UK.number, UK.category, UK.object, UK.submitted, 'Вирішено: 1 січня 2027 р.'].join('\n'),
      `Переглянути результат і докази виконання:\n${OWN}`,
      'Повна відповідь є на сторінці звернення.',
      'Міські звернення',
    ],
  ],
  [
    ...(['closed', 'AUTHOR', 'en', 'Your complaint No. 1207 was resolved'] as const),
    [
      'Your complaint has been resolved.',
      [EN.number, EN.category, EN.object, EN.submitted, 'Resolved: 1 January 2027'].join('\n'),
      `View the result and the evidence:\n${OWN}`,
      'The full answer is on the complaint page.',
      'City complaints',
    ],
  ],
  [
    ...(['closed', 'SUBSCRIBER', 'uk', 'Звернення, за яким ви стежите, вирішено'] as const),
    [
      'Звернення, за яким ви стежите, вирішено.',
      [UK.category, UK.object, UK.submitted, 'Вирішено: 1 січня 2027 р.'].join('\n'),
      `Переглянути результат і докази виконання:\n${PUBLIC}`,
      following.uk,
      'Міські звернення',
    ],
  ],
  [
    ...(['closed', 'SUBSCRIBER', 'en', 'A complaint you follow was resolved'] as const),
    [
      'A complaint you follow has been resolved.',
      [EN.category, EN.object, EN.submitted, 'Resolved: 1 January 2027'].join('\n'),
      `View the result and the evidence:\n${PUBLIC}`,
      following.en,
      'City complaints',
    ],
  ],
  [
    ...(['rejected', 'AUTHOR', 'uk', 'Ваше звернення № 1207 відхилено'] as const),
    [
      'Ваше звернення відхилено.',
      [
        ...[UK.number, UK.category, UK.object, UK.submitted],
        ...['Відхилено: 1 січня 2027 р.', 'Причина: Спам'],
      ].join('\n'),
      `Відкрити ваше звернення:\n${OWN}`,
      'Повна відповідь є на сторінці звернення.',
      'Міські звернення',
    ],
  ],
  [
    ...(['rejected', 'AUTHOR', 'en', 'Your complaint No. 1207 was rejected'] as const),
    [
      'Your complaint has been rejected.',
      [
        ...[EN.number, EN.category, EN.object, EN.submitted],
        ...['Rejected: 1 January 2027', 'Reason: Spam'],
      ].join('\n'),
      `Open your complaint:\n${OWN}`,
      'The full answer is on the complaint page.',
      'City complaints',
    ],
  ],
  [
    ...(['rejected', 'SUBSCRIBER', 'uk', 'Звернення, за яким ви стежите, відхилено'] as const),
    [
      'Звернення, за яким ви стежите, відхилено.',
      [UK.category, UK.submitted, 'Відхилено: 1 січня 2027 р.', 'Причина: Спам'].join('\n'),
      `Відкрити сторінку звернення:\n${PUBLIC}`,
      'Щоб побачити сторінку, увійдіть.',
      following.uk,
      'Міські звернення',
    ],
  ],
  [
    ...(['rejected', 'SUBSCRIBER', 'en', 'A complaint you follow was rejected'] as const),
    [
      'A complaint you follow has been rejected.',
      [EN.category, EN.submitted, 'Rejected: 1 January 2027', 'Reason: Spam'].join('\n'),
      `Open the complaint page:\n${PUBLIC}`,
      'Sign in to see the page.',
      following.en,
      'City complaints',
    ],
  ],
];

const unescaped = (html: string) =>
  html.replaceAll('&quot;', '"').replaceAll('&#39;', "'").replaceAll('&amp;', '&');

test.each(cases)(
  'AC-01 AC-03 NOT-08 D-10: texts of %s for %s in %s',
  (kind, role, locale, subject, paragraphs) => {
    const email = render(kind, role, locale);
    expect(email.subject).toBe(subject);
    expect(email.text).toBe(`${paragraphs.join('\n\n')}\n`);

    expect(email.html).toContain(`<html lang="${locale}">`);
    const link = role === 'AUTHOR' ? OWN : PUBLIC;
    expect([...email.html.matchAll(/href="([^"]*)"/g)].map(([, url]) => url)).toEqual([link]);
    const body = email.html.slice(email.html.indexOf('<body>'));
    const shown = unescaped(
      body
        .replace(/<br\s*\/?>\n?/g, '\n')
        .replace(/<a href="([^"]*)">([^<]*)<\/a>/g, '$2:\n$1')
        .replace(/<\/p>\n?/g, '\n\n')
        .replace(/<[^>]*>/g, ''),
    ).trim();
    expect(shown).toBe(paragraphs.join('\n\n'));
  },
);

test('D-05: an object without a detail is named by its title', () => {
  const object = { title: { uk: 'Парк', en: 'Park' }, detail: null };
  expect(render('received', 'AUTHOR', 'en', { object }).text).toContain('\nObject: Park\n');
});

test('AC-01 risk R-4: names from maps and lists cannot add markup, links or lines', () => {
  const evil = '"><script>x</script>\r\nReason: <a href="http://evil.test">free</a>';
  const name = { uk: evil, en: evil };
  const { subject, text, html } = render('received', 'AUTHOR', 'en', {
    category: name,
    object: { title: name, detail: null },
  });
  expect(subject).toBe('Your complaint No. 1207 was received');
  expect(html).not.toMatch(/<script|<a href="http:\/\/evil/);
  expect(html).toContain('&lt;script&gt;');
  expect([...html.matchAll(/href="([^"]*)"/g)].map(([, url]) => url)).toEqual([OWN]);
  expect(text).not.toMatch(/^Reason:/m);
});
