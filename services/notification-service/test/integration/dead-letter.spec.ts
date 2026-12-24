import { randomUUID } from 'node:crypto';
import { createServer, type AddressInfo } from 'node:net';
import { EVENT_EXCHANGE, NOTIFICATION_QUEUE } from '@msrp/contracts/events';
import type { GetMessage } from 'amqplib';
import { expect, test } from 'vitest';
import { emailsTo } from './environment.ts';
import { FakeClock, SECOND, useNotificationSuite } from './harness.ts';

const suite = useNotificationSuite();

/** Takes every message of a queue and then returns them to it. */
async function read(queue: string): Promise<GetMessage[]> {
  const messages: GetMessage[] = [];
  for (;;) {
    const message = await suite.channel.get(queue);
    if (!message) break;
    messages.push(message);
  }
  for (const message of messages) suite.channel.nack(message, false, true);
  return messages;
}

/** A mail server that refuses every recipient and repeats the address in its answer. */
async function startRefusingServer() {
  const server = createServer((socket) => {
    socket.on('error', () => undefined);
    socket.write('220 test\r\n');
    socket.on('data', (data) => {
      const line = data.toString().trim();
      socket.write(line.startsWith('RCPT') ? `550 refused ${line}\r\n` : '250 ok\r\n');
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  return { server, port: (server.address() as AddressInfo).port };
}

test('AC-NFR-13 AC-NFR-09: only unprocessable messages are dead-lettered, nothing leaks', async () => {
  const reason = `reason-${randomUUID()}`;
  const confirmation = suite.confirmation('leak-check');
  const valid = [
    confirmation,
    suite.decision('leak-check', 'uk'),
    suite.decision('leak-check', 'en', reason),
  ];
  const secrets = [
    reason,
    ...valid.map(({ recipient }) => recipient),
    ...valid.flatMap(({ link }) => link.split('#t=')[1] ?? []),
  ];
  expect(secrets).toHaveLength(6);

  // The service is stopped. The changed copy keeps the event ID and comes after the original.
  for (const { event } of valid) await suite.publish(event);
  const copy = JSON.stringify({ ...confirmation.event, type: 'identity.email-requested.v99' });
  suite.channel.sendToQueue(NOTIFICATION_QUEUE.name, Buffer.from(copy));
  const notJson = `broken ${randomUUID()}`;
  suite.channel.publish(EVENT_EXCHANGE, 'staff.access-decided.v1', Buffer.from(notJson));
  await suite.channel.waitForConfirms();
  const waiting = await read(NOTIFICATION_QUEUE.name);
  expect(waiting).toHaveLength(5);

  // First every email is refused, so that the error paths are searched too.
  const clock = new FakeClock();
  const refusing = await startRefusingServer();
  const smtp = { url: `smtp://127.0.0.1:${refusing.port}`, from: 'no-reply@msrp.example' };
  const failing = await suite.start({ clock, smtp });
  for (const { event } of valid) {
    await suite.waitFor(event, { status: 'PENDING', attempts: 1, last_error_code: 'EENVELOPE' });
  }
  await expect.poll(() => suite.deadLetters()).toBe(2);
  await suite.stop(failing);
  refusing.server.close();

  clock.advance(30 * SECOND);
  await suite.start({ clock });
  for (const { event, recipient } of valid) {
    await suite.waitFor(event, { status: 'SENT', attempts: 2 });
    expect(await emailsTo(recipient)).toHaveLength(1);
  }

  const dead = await read(NOTIFICATION_QUEUE.deadLetterName);
  expect(dead.map(({ content }) => content.toString()).sort()).toEqual([copy, notJson].sort());
  const rejections = suite.output
    .filter((line) => line.includes('event rejected'))
    .map((line) => JSON.parse(line) as unknown);
  const rejection = { service: 'notification-service', level: 'error', message: 'event rejected' };
  expect(rejections).toHaveLength(2);
  expect(rejections).toContainEqual({
    ...rejection,
    eventId: confirmation.event.eventId,
    reason: 'unknown type or version',
  });
  expect(rejections).toContainEqual({ ...rejection, eventId: null, reason: 'not JSON' });
  expect(suite.output.join()).not.toContain(notJson);

  const { rows } = await suite.db.query<{ row: string }>('SELECT d::text AS row FROM delivery d');
  expect(rows).toHaveLength(3);
  expect(suite.output.filter((line) => line.includes('will retry'))).toHaveLength(3);
  const dump = (messages: GetMessage[]) =>
    messages.map(({ content, properties }) => content.toString() + JSON.stringify(properties));
  const places = {
    output: suite.output.join('\n'),
    table: rows.map(({ row }) => row).join('\n'),
    waiting: dump(waiting).join('\n'),
    deadLetters: dump(dead).join('\n'),
  };
  for (const [place, content] of Object.entries(places)) {
    expect(content.length, place).toBeGreaterThan(0);
    // Reports the place and the kind of value, never the value.
    expect(
      secrets.map((secret) => content.includes(secret)),
      place,
    ).not.toContain(true);
    expect(content.includes('@example.test'), place).toBe(false);
  }
});
