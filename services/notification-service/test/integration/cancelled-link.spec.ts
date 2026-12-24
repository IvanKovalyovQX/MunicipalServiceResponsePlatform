import { beforeAll, expect, test } from 'vitest';
import { emailsTo } from './environment.ts';
import { FakeClock, HOUR, SECOND, useNotificationSuite } from './harness.ts';

const suite = useNotificationSuite();
const clock = new FakeClock();
beforeAll(async () => {
  await suite.start({ clock });
});

test('AC-83 PRV-07 DF-26: an email whose request is over is not sent', async () => {
  const { recipient, emailRequestId, event } = suite.confirmation('cancelled');
  // The first attempt fails; before the next one the account is deleted.
  suite.identity.emailRequest(emailRequestId, { status: 503 });
  await suite.publish(event);
  await suite.waitFor(event, { status: 'PENDING', attempts: 1, last_error_code: 'IDENTITY_503' });
  suite.identity.emailRequest(emailRequestId, { status: 410 });
  clock.advance(30 * SECOND);
  await suite.waitFor(event, { status: 'CANCELLED', attempts: 2 });
  const line = suite.output.find((entry) => entry.includes('no longer needed'));
  expect(line).toContain(event.eventId);
  suite.output.length = 0;

  // A cancelled delivery is never tried again: only the other email causes a request.
  const requests = suite.identity.requests.length;
  clock.advance(HOUR);
  const other = suite.confirmation('other');
  await suite.publish(other.event);
  await suite.waitFor(other.event, { status: 'SENT' });
  expect(suite.identity.requests).toHaveLength(requests + 1);
  expect(await emailsTo(recipient)).toEqual([]);
});

test('NOT-07: a 404, as from a wrong address, does not lose the email', async () => {
  const { emailRequestId, notice, event } = suite.confirmation('misrouted');
  suite.identity.emailRequest(emailRequestId, { status: 404, body: { code: 'NOT_FOUND' } });
  await suite.publish(event);
  await suite.waitFor(event, { status: 'PENDING', attempts: 1, last_error_code: 'IDENTITY_404' });
  suite.identity.emailRequest(emailRequestId, { status: 200, body: notice });
  clock.advance(30 * SECOND);
  await suite.waitFor(event, { status: 'SENT', attempts: 2 });
});
