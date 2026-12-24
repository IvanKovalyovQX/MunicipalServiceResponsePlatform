import { createServer, type AddressInfo } from 'node:net';
import type { INestApplication } from '@nestjs/common';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { emailsTo, smtpTarget } from './environment.ts';
import { FakeClock, HOUR, SECOND, useNotificationSuite } from './harness.ts';
import { TcpProxy } from '@msrp/test-kit';

const suite = useNotificationSuite();
const from = 'MSRP <no-reply@msrp.example>';
let clock: FakeClock;
let smtp: TcpProxy;
let app: INestApplication;

beforeEach(async () => {
  await suite.db.query('TRUNCATE delivery');
  clock = new FakeClock();
  smtp = await new TcpProxy(smtpTarget).up();
  app = await suite.start({
    clock,
    smtp: { url: `smtp://127.0.0.1:${smtp.port}`, from, timeoutMs: 2_000 },
  });
});
afterEach(async () => {
  await suite.stop(app);
  await smtp.down();
});

test('AC-74 NOT-07: emails wait for the mail server, then each is sent once', async () => {
  await smtp.down();
  const both = [suite.confirmation('registration'), suite.decision('approval', 'uk')];
  for (const { event } of both) await suite.publish(event);
  for (const { event } of both) await suite.waitFor(event, { status: 'PENDING', attempts: 1 });
  for (const [index, wait] of [30, 60, 120].entries()) {
    clock.advance(wait * SECOND);
    for (const { event } of both) {
      await suite.waitFor(event, { status: 'PENDING', attempts: index + 2 });
    }
  }

  await smtp.up();
  clock.advance(240 * SECOND);
  for (const { event, recipient, link } of both) {
    await suite.waitFor(event, { status: 'SENT', attempts: 5 });
    const emails = await emailsTo(recipient);
    expect(emails).toHaveLength(1);
    expect(emails[0]!.Text).toContain(link);
  }
});

test('spec 5.8: nothing is tried before its time', async () => {
  await smtp.down();
  const waiting = suite.confirmation('waiting');
  await suite.publish(waiting.event);
  await suite.waitFor(waiting.event, { attempts: 1 });
  await smtp.up();
  clock.advance(30 * SECOND - 1);
  // A later delivery passes through every step meanwhile.
  const later = suite.confirmation('later');
  await suite.publish(later.event);
  await suite.waitFor(later.event, { status: 'SENT' });
  expect(await suite.row(waiting.event)).toMatchObject({ status: 'PENDING', attempts: 1 });
  clock.advance(1);
  await suite.waitFor(waiting.event, { status: 'SENT', attempts: 2 });
});

test('DF-26: after 24 hours the delivery fails with an error log line', async () => {
  await smtp.down();
  const { event, recipient } = suite.confirmation('expired');
  await suite.publish(event);
  await suite.waitFor(event, { attempts: 1 });
  clock.advance(24 * HOUR);
  await suite.waitFor(event, { status: 'FAILED', attempts: 2 });
  const lines = suite.output.filter(
    (line) => line.includes('within the retry limit') && line.includes(event.eventId),
  );
  expect(lines).toHaveLength(1);
  expect(lines[0]).toContain('"level":"error"');

  await smtp.up();
  clock.advance(HOUR);
  const later = suite.confirmation('later');
  await suite.publish(later.event);
  await suite.waitFor(later.event, { status: 'SENT' });
  expect(await emailsTo(recipient)).toEqual([]);
});

test('NOT-07: an unavailable or slow identity-service only delays the email', async () => {
  const { event, emailRequestId, notice, recipient } = suite.confirmation('identity');
  suite.identity.emailRequest(emailRequestId, () => new Promise(() => undefined));
  await suite.publish(event);
  await suite.waitFor(event, { attempts: 1, last_error_code: 'IDENTITY_UNAVAILABLE' });
  suite.identity.emailRequest(emailRequestId, { status: 401 });
  clock.advance(30 * SECOND);
  await suite.waitFor(event, { attempts: 2, last_error_code: 'IDENTITY_401' });
  suite.identity.emailRequest(emailRequestId, { status: 200, body: notice });
  clock.advance(60 * SECOND);
  await suite.waitFor(event, { status: 'SENT', attempts: 3 });
  expect(await emailsTo(recipient)).toHaveLength(1);
});

test('NOT-07: a mail server that accepts connections but never answers times out', async () => {
  await suite.stop(app);
  const silent = createServer((socket) => socket.on('error', () => undefined));
  await new Promise<void>((resolve) => silent.listen(0, '127.0.0.1', resolve));
  const { port } = silent.address() as AddressInfo;
  app = await suite.start({
    clock,
    smtp: { url: `smtp://127.0.0.1:${port}`, from, timeoutMs: 300 },
  });
  const { event } = suite.confirmation('silent');
  await suite.publish(event);
  await suite.waitFor(event, { status: 'PENDING', attempts: 1, last_error_code: 'ETIMEDOUT' });
  silent.close();
});
