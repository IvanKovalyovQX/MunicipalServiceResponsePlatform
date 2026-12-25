import { readFileSync } from 'node:fs';
import type { MediaItem } from '@msrp/contracts';
import { eicar, photo, picture, videoWithEverything } from 'media-service/test-files';
import { LOGS } from '../stack/env.ts';
import { emailsTo } from './fixtures/mail.ts';
import {
  accountId,
  base,
  download,
  itemOf,
  processed,
  requestUpload,
  rows,
  sendForm,
  sentFile,
} from './fixtures/media.ts';
import { activeStaff, CITY_A, signedInResident } from './fixtures/people.ts';
import { expect, test } from './fixtures/test.ts';
import { expectSchema } from './openapi.ts';

const MINUTE = 60_000;
const minutesAhead = (time: string | undefined) => (Date.parse(time ?? '') - Date.now()) / MINUTE;

for (const side of ['resident', 'staff'] as const) {
  test(`AC-01 CMP-02 CMP-03: a photo and a video of a ${side}, end to end`, async ({ root }) => {
    test.setTimeout(3 * MINUTE);
    const { visitor } =
      side === 'staff'
        ? await activeStaff(root, { role: 'EXECUTOR', cityId: CITY_A })
        : await signedInResident();
    const files = [
      ['PHOTO', await photo('png')],
      ['VIDEO', await videoWithEverything()],
    ] as const;
    await Promise.all(
      files.map(async ([kind, bytes]) => {
        const ticket = await requestUpload(visitor, side, kind, bytes.length);
        expectSchema('UploadTicket', ticket);
        expect(Math.abs(minutesAhead(ticket.expiresAt) - 15)).toBeLessThan(1);
        expect(await sendForm(ticket, bytes)).toBe(204);
        const completed = visitor.post(`${base(side)}/${ticket.id}/complete`, {}, 200);
        expect((await visitor.json<MediaItem>(completed)).status).toBe('PROCESSING');
        const read = () => itemOf(visitor, side, ticket.id);
        await expect
          .poll(async () => (await read()).status, { timeout: 2 * MINUTE })
          .not.toBe('PROCESSING');
        const item = expectSchema('MediaItem', await read());
        expect(item).toMatchObject({ status: 'READY', attached: false, kind });
        expect(Math.abs(minutesAhead(item.expiresAt) - 24 * 60)).toBeLessThan(1);
        const preview = await download(item.preview?.url);
        expect(preview.subarray(0, 3).toString('hex')).toBe('ffd8ff');
        const { width, height } = await picture(preview);
        expect(Math.max(width, height)).toBeLessThanOrEqual(480);
      }),
    );
  });
}

test('AC-30 DF-05: a harmful file is refused without naming what was found', async () => {
  test.setTimeout(2 * MINUTE);
  const { visitor, email } = await signedInResident();
  const emails = (await emailsTo(email)).length;
  const item = await processed(visitor, 'resident', 'PHOTO', eicar());
  expect(item).toMatchObject({ status: 'FAILED', reason: 'UNSAFE' });
  expect(JSON.stringify(item)).not.toMatch(/eicar/i);
  const log = () => readFileSync(new URL('media-service.log', LOGS), 'utf8');
  await expect.poll(log).toContain(item.id);
  const line = log()
    .split('\n')
    .find((text) => text.includes(item.id));
  expect(line).toContain('UNSAFE');
  expect(log()).not.toMatch(/eicar/i);
  // The person is not punished for it.
  await visitor.get('/me', 200);
  await sentFile(visitor, 'resident');
  expect(await emailsTo(email)).toHaveLength(emails);
});

test('AC-04 CMP-03: bad upload requests stay bad through the gateway', async () => {
  const { visitor } = await signedInResident();
  const good = { kind: 'PHOTO', size: 1000, cityId: CITY_A };
  for (const change of [{ size: 0 }, { size: '10' }, { kind: 'AUDIO' }, { fileName: 'x.jpg' }]) {
    await visitor.post('/media/uploads', { ...good, ...change }, 400);
  }
  await visitor.post('/media/uploads', {}, 400);
  const owner = await accountId(visitor, 'resident');
  expect(await rows('SELECT 1 FROM media WHERE owner_id = $1', [owner])).toEqual([]);
});
