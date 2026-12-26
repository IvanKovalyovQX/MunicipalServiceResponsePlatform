import { randomUUID } from 'node:crypto';
import type { MediaItem, MediaKind, UploadTicket } from '@msrp/contracts';
import type { MediaFacts, MediaLinks } from '@msrp/contracts/internal';
import { expect } from '@playwright/test';
import { MARKERS, photo, video } from 'media-service/test-files';
import pg from 'pg';
import { stackEnv, url } from '../../stack/env.ts';
import { CITY_A } from './people.ts';
import { remember } from './secrets.ts';
import type { Visitor } from './visitor.ts';

export type Side = 'resident' | 'staff';
export const base = (side: Side) => (side === 'staff' ? '/staff/media' : '/media');
/** Tags of the test files. The rest of the list are words of the formats themselves. */
remember('file tag', ...MARKERS.filter((mark) => /^Test|\d/.test(mark)));

export async function requestUpload(
  visitor: Visitor,
  side: Side,
  kind: MediaKind,
  size: number,
  cityId = CITY_A,
) {
  const body = { kind, size, ...(side === 'resident' && { cityId }) };
  const ticket = await visitor.json<UploadTicket>(visitor.post(`${base(side)}/uploads`, body, 201));
  const { Policy: policy, 'X-Amz-Signature': signature } = ticket.upload.fields;
  if (policy) remember('upload policy', policy);
  if (signature) remember('signature', signature);
  return ticket;
}

/** Sends the form as a browser does: the file is the last field. */
export async function sendForm({ upload }: UploadTicket, bytes: Buffer): Promise<number> {
  const form = new FormData();
  for (const [name, value] of Object.entries(upload.fields)) form.append(name, value);
  form.append('file', new Blob([new Uint8Array(bytes)]), 'private-file-name.jpg');
  remember('file name', 'private-file-name');
  return (await fetch(upload.url, { method: 'POST', body: form })).status;
}

/** A small photo that the service accepts. */
export const photoBytes = (): Promise<Buffer> => photo('jpg', 320, 240);
export const videoBytes = (): Promise<Buffer> => video({ name: 'work.mp4' });

/** Requested and sent, but not completed. */
export async function sentFile(
  visitor: Visitor,
  side: Side,
  kind: MediaKind = 'PHOTO',
  bytes?: Buffer,
): Promise<string> {
  const file = bytes ?? (await photo('png', 80, 60));
  const ticket = await requestUpload(visitor, side, kind, file.length);
  expect(await sendForm(ticket, file)).toBe(204);
  return ticket.id;
}

export const itemOf = (visitor: Visitor, side: Side, id: string) =>
  visitor.json<MediaItem>(visitor.get(`${base(side)}/${id}`, 200));

/** Uploads a file and waits for the end of its processing. */
export async function processed(visitor: Visitor, side: Side, kind: MediaKind, bytes?: Buffer) {
  const id = await sentFile(visitor, side, kind, bytes);
  const answer = visitor.post(`${base(side)}/${id}/complete`, {}, 200);
  expect((await visitor.json<MediaItem>(answer)).status).toBe('PROCESSING');
  await expect
    .poll(async () => (await itemOf(visitor, side, id)).status, { timeout: 120_000 })
    .not.toBe('PROCESSING');
  return itemOf(visitor, side, id);
}

/** What complaint-service will call. It does not exist yet. */
export async function internal<T>(
  path: string,
  body: object,
): Promise<{ status: number; body: T }> {
  const response = await fetch(`${url('media')}/internal/media/${path}`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-msrp-service-token': stackEnv().MEDIA_COMPLAINT_TOKEN,
    },
    body: JSON.stringify(body),
  });
  const text = await response.text();
  return { status: response.status, body: (text ? JSON.parse(text) : null) as T };
}
export const attach = (ownerId: string, side: Side, complaintId: string, mediaIds: string[]) =>
  internal<{ items: MediaFacts[] }>('attachments', {
    ...{ complaintId, ownerId, mediaIds, cityId: CITY_A },
    ...(side === 'staff'
      ? { ownerType: 'STAFF', purpose: 'EVIDENCE', resolutionNo: 1 }
      : { ownerType: 'RESIDENT', purpose: 'REPORT' }),
  });
export async function linksOf(complaintId: string, mediaIds: string[]) {
  const { status, body } = await internal<{ items: MediaLinks[] }>('links', {
    complaintId,
    mediaIds,
  });
  expect(status).toBe(200);
  for (const { file, preview } of body.items) {
    for (const link of [file, preview]) if (link) rememberLink(link.url);
  }
  return body.items;
}
const rememberLink = (link: string) =>
  remember('signature', new URL(link).searchParams.get('X-Amz-Signature') ?? 'X-Amz-Signature');

export const accountId = async (visitor: Visitor, side: Side) =>
  (await visitor.json<{ id: string }>(visitor.get(side === 'staff' ? '/staff/me' : '/me', 200))).id;

export async function download(link: string | undefined): Promise<Buffer> {
  if (!link) throw new Error('There is no link');
  rememberLink(link);
  const response = await fetch(link);
  expect(response.status).toBe(200);
  return Buffer.from(await response.arrayBuffer());
}

/** The cleaned file and its preview, which only a complaint gives out. */
export async function results(visitor: Visitor, side: Side, id: string) {
  const complaintId = randomUUID();
  expect((await attach(await accountId(visitor, side), side, complaintId, [id])).status).toBe(200);
  const [links] = await linksOf(complaintId, [id]);
  return { file: await download(links?.file?.url), preview: await download(links?.preview?.url) };
}

/** Reads the database of the test stack, to prove what an answer cannot show. */
export async function rows(
  text: string,
  values: unknown[] = [],
): Promise<Record<string, unknown>[]> {
  const client = new pg.Client({ connectionString: stackEnv().MEDIA_DATABASE_URL });
  await client.connect();
  try {
    return (await client.query<Record<string, unknown>>(text, values)).rows;
  } finally {
    await client.end();
  }
}
export const ownRow = async (id: string) =>
  (await rows('SELECT * FROM media WHERE id = $1', [id]))[0];
