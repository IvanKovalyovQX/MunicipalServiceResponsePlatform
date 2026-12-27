import { randomBytes, randomUUID } from 'node:crypto';
import { TotpCipher } from 'identity-service/totp-cipher';
import type { DataD } from './data-d.ts';

const [COMPLAINTS, REPORT_PHOTOS, CLOSED, VIDEOS, STAFF] = [5_000, 2_000, 1_000, 10, 20];
const PHOTO_BYTES = 300_000;
const VIDEO_BYTES = 100 * 1024 * 1024;

/** Runs the work for 0 to count - 1, a few at a time. */
async function each(count: number, work: (index: number) => Promise<unknown>): Promise<void> {
  let next = 0;
  const worker = async () => {
    while (next < count) await work(next++);
  };
  await Promise.all(Array.from({ length: 8 }, worker));
}

/** About the size of a city after its first months. */
export async function fillLarge(data: DataD, totpKey: string): Promise<void> {
  data.keepConnections();
  const cipher = new TotpCipher(totpKey, '1');
  await each(STAFF, (index) => {
    const id = randomUUID();
    return data.sql(
      'identity',
      `INSERT INTO staff (id, email, name, status, locale, totp_secret, totp_key_id,
         totp_enrolled_at, created_at)
       VALUES ($1, $2, 'Test Person', 'ACTIVE', 'uk', $3, '1', now(), now())`,
      [id, `staff${index}@example.org`, cipher.encrypt('JBSWY3DPEHPK3PXP', id)],
    );
  });
  await each(COMPLAINTS, async (index) => {
    const photos = index < REPORT_PHOTOS ? [await data.addPhoto('RESIDENT', PHOTO_BYTES)] : [];
    const text = `Invented complaint ${index} `.padEnd(400, 'about a broken street light. ');
    const id = await data.submit(200_000 + index, text, photos);
    if (index < CLOSED) await data.close(id);
    data.photos.clear();
  });
  for (let index = 0; index < VIDEOS; index++) {
    const id = await data.addPhoto('RESIDENT');
    await data.put(data.buckets.media, `${id}/1/file`, randomBytes(VIDEO_BYTES));
  }
  await data.release();
}
