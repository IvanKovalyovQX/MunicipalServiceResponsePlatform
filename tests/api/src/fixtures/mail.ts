import { expect } from '@playwright/test';
import { remember } from './secrets.ts';

const MAILPIT = 'http://localhost:8025/api/v1';

export interface Email {
  readonly Subject: string;
  readonly Text: string;
  readonly HTML: string;
}

/** How the subjects of emails about a unit above its threshold begin. */
const ALERTS = ['Перевищено поріг прострочення: ', 'Overdue threshold exceeded: '];
export const isAlert = ({ Subject }: Email) => ALERTS.some((start) => Subject.startsWith(start));

/** All emails to one address, newest first. */
export async function emailsTo(address: string, filter = ''): Promise<Email[]> {
  const query = encodeURIComponent(`to:"${address}"${filter}`);
  const found = (await (await fetch(`${MAILPIT}/search?query=${query}`)).json()) as {
    messages: { ID: string }[];
  };
  return Promise.all(
    found.messages.map(async ({ ID }) => {
      return (await (await fetch(`${MAILPIT}/message/${ID}`)).json()) as Email;
    }),
  );
}

/**
 * Waits until exactly `count` emails have arrived and returns the newest. For staff, emails about
 * units are left out: other tests can make units of the same city overdue at any moment.
 */
export async function newestEmail(address: string, count = 1): Promise<Email> {
  const isStaff = address.startsWith('staff-');
  const filter = isStaff ? ALERTS.map((start) => ` !subject:"${start.trim()}"`).join('') : '';
  const found = () => emailsTo(address, filter);
  await expect
    .poll(async () => (await found()).length, { timeout: 60_000, intervals: [200] })
    .toBe(count);
  const [email] = await found();
  return email as Email;
}

export const linksIn = ({ Text }: Email) => Text.match(/https?:\/\/[^\s<>")]+/g) ?? [];

export function tokenIn(email: Email): string {
  const token = linksIn(email)
    .map((link) => new URL(link).hash)
    .find((hash) => hash.startsWith('#t='))
    ?.slice(3);
  if (!token) throw new Error('The email has no one-time link');
  remember('link token', token);
  return token;
}
