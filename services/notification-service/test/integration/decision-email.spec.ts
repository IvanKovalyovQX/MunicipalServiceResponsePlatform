import { beforeAll, expect, test } from 'vitest';
import { emailsTo } from './environment.ts';
import { useNotificationSuite } from './harness.ts';

const suite = useNotificationSuite();
beforeAll(async () => {
  await suite.start();
});

test('AC-36 NOT-05: a rejected applicant gets the decision and the reason in English', async () => {
  const { recipient, link, event } = suite.decision('rejected', 'en', 'Unknown person');
  await suite.publish(event);
  await suite.waitFor(event, { status: 'SENT', attempts: 1, last_error_code: null });
  const emails = await emailsTo(recipient);
  expect(emails).toHaveLength(1);
  expect(emails[0]!.Subject).toBe('Your access request was rejected');
  expect(emails[0]!.Text).toContain('Reason: Unknown person');
  expect(emails[0]!.Text).toContain(link);
});

test.each([
  ['uk', undefined, 'Ваш запит на доступ схвалено'],
  ['en', undefined, 'Your access request was approved'],
  ['uk', 'Невідома особа', 'Ваш запит на доступ відхилено'],
  ['en', 'Unknown person', 'Your access request was rejected'],
] as const)(
  "AC-76 NOT-08: a decision is in the applicant's language: %s, reason %s",
  async (locale, reason, subject) => {
    const { recipient, link, event } = suite.decision('decision', locale, reason);
    await suite.publish(event);
    await suite.waitFor(event, { status: 'SENT' });
    const emails = await emailsTo(recipient);
    expect(emails.map(({ Subject }) => Subject)).toEqual([subject]);
    expect(emails[0]!.HTML).toContain(`<html lang="${locale}">`);
    expect(emails[0]!.HTML).toContain(`href="${link}"`);
  },
);
