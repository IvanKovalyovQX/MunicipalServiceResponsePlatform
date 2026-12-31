import { expect, test } from 'vitest';
import {
  parseControllers,
  parseUnitName,
  renderThresholdEmail,
  thresholdNoticeFor,
  type ThresholdMessage,
} from './threshold-email.ts';

const PREFIX = 'stage2-threshold-email';
const UNIT = 'b0000000-0000-4000-8000-000000000001';
const STAFF = 'c0000000-0000-4000-8000-000000000001';
const names = { uk: 'Дороги, Північний', en: 'Roads, North' };
const message = (extra: Partial<ThresholdMessage> = {}): ThresholdMessage => ({
  ...{ active: 4, overdue: 1, thresholdPercent: 20, unit: names, locale: 'uk' },
  servicePortalUrl: 'http://portal.test/some/path?x=1#y',
  ...extra,
});
const UK = {
  subject: 'Перевищено поріг прострочення: Дороги, Північний',
  before: [
    'Частка прострочених звернень підрозділу перевищила його поріг.',
    'Підрозділ: Дороги, Північний\nПрострочено серед активних: 25,0% (1 з 4)\nПоріг: 20%',
  ],
  link: 'Відкрити статистику',
  after: [
    'На сторінці показано поточний стан, тому цифри можуть відрізнятися. Щоб її побачити, увійдіть до порталу.',
    'Новий лист про цей підрозділ може надійти лише після того, як частка перестане перевищувати поріг.',
    'Ви отримали цей лист, бо маєте роль контролера в цьому місті.',
    'Міські звернення',
  ],
};
const EN = {
  subject: 'Overdue threshold exceeded: Roads, North',
  before: [
    'The share of overdue complaints of a unit went above its threshold.',
    'Unit: Roads, North\nOverdue among active: 25.0% (1 of 4)\nThreshold: 20%',
  ],
  link: 'Open the statistics',
  after: [
    'The page shows the present state, so the figures can differ. Sign in to the portal to see it.',
    'Another email about this unit can come only after its share is no longer above the threshold.',
    'You receive this because you are a controller of this city.',
    'City complaints',
  ],
};
const LINK = 'http://portal.test/statistics';

test.each([
  ['uk', UK],
  ['en', EN],
] as const)(
  `${PREFIX} AC-03 NOT-08 NOT-06: the whole email in %s, as text and HTML`,
  (locale, it) => {
    const { subject, text, html } = renderThresholdEmail(message({ locale }));
    expect(subject).toBe(it.subject);
    expect(text).toBe(`${[...it.before, `${it.link}:\n${LINK}`, ...it.after].join('\n\n')}\n`);
    const parts = [
      ...it.before.map((part) => `<p>${part.replaceAll('\n', '<br>')}</p>`),
      `<p><a href="${LINK}">${it.link}</a></p>`,
      ...it.after.map((part) => `<p>${part}</p>`),
    ];
    expect(html).toContain(`<html lang="${locale}">`);
    // All parts, in this order, and nothing between them.
    expect(html).toContain(`<body>\n${parts.join('\n')}\n</body>`);
    for (const body of [text, html]) {
      expect(body.match(/https?:\/\/[^\s"<]+/g)).toEqual([LINK]);
      expect(body).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-/);
    }
  },
);

test(`${PREFIX} AC-03 (names): a break in a name becomes a space, and HTML is escaped`, () => {
  const unit = { uk: 'x', en: `<b>"Roads"</b>\r\n &\u0007 lights,\u2028North's` };
  const { subject, text, html } = renderThresholdEmail(message({ unit, locale: 'en' }));
  const plain = `<b>"Roads"</b> & lights, North's`;
  expect(subject).toBe(`Overdue threshold exceeded: ${plain}`);
  expect(text).toContain(`\nUnit: ${plain}\n`);
  const escaped = '&lt;b&gt;&quot;Roads&quot;&lt;/b&gt; &amp; lights, North&#39;s';
  expect(html).toContain(`<br>`);
  expect(html).toContain(`Unit: ${escaped}<br>`);
  expect(html).toContain(`<title>Overdue threshold exceeded: ${escaped}</title>`);
  expect(html).not.toContain('<b>');
});

test(`${PREFIX} AC-02: the recipients are IDs, each once, and none is a valid answer`, () => {
  expect(parseControllers({ staffIds: [STAFF, UNIT, STAFF] })).toEqual([STAFF, UNIT]);
  expect(parseControllers({ staffIds: [] })).toEqual([]);
  for (const wrong of [null, [], {}, { staffIds: null }, { staffIds: ['x'] }, { staffIds: [1] }]) {
    expect(() => parseControllers(wrong), JSON.stringify(wrong)).toThrow('INVALID_RECIPIENTS');
  }
});

test(`${PREFIX} AC-06: an unknown unit or a missing name is an error, never an email with an ID`, () => {
  const item = (name: unknown, id = UNIT) => ({
    items: [
      { id: STAFF, name: names },
      { id, name },
    ],
  });
  expect(parseUnitName(item(names), UNIT)).toEqual(names);
  expect(() => parseUnitName(item(names, STAFF), UNIT)).toThrow('UNKNOWN_UNIT');
  expect(() => parseUnitName({ items: [] }, UNIT)).toThrow('UNKNOWN_UNIT');
  for (const name of [
    undefined,
    null,
    'Roads',
    { uk: 'x' },
    { uk: '', en: 'x' },
    { uk: 'x', en: ' \n' },
  ]) {
    expect(() => parseUnitName(item(name), UNIT), JSON.stringify(name)).toThrow('INVALID_UNITS');
  }
  for (const wrong of [null, [], {}, { items: 'x' }]) {
    expect(() => parseUnitName(wrong, UNIT), JSON.stringify(wrong)).toThrow('INVALID_UNITS');
  }
});

test(`${PREFIX} AC-08: only an event about a threshold is taken`, () => {
  const envelope = { eventId: UNIT, correlationId: UNIT, occurredAt: '2026-12-24T11:00:00.000Z' };
  const data = { cityId: UNIT, districtId: UNIT, departmentId: UNIT, unitId: STAFF };
  const figures = { active: 4, overdue: 1, thresholdPercent: 20 };
  expect(
    thresholdNoticeFor({
      ...envelope,
      type: 'threshold.exceeded.v1',
      data: { ...data, ...figures },
    }),
  ).toEqual({ cityId: UNIT, unitId: STAFF, ...figures });
  expect(
    thresholdNoticeFor({ ...envelope, type: 'citizen.deleted.v1', data: { citizenId: UNIT } }),
  ).toBeNull();
});
