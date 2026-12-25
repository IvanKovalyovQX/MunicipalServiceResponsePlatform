import type {
  ModerationResult,
  OwnComplaint,
  PublicComplaint,
  ReopenedComplaint,
  Unit,
} from '@msrp/contracts';
import { expectSchema } from '../openapi.ts';
import { complaintRows } from './complaints.ts';
import { processed } from './media.ts';
import { done, evidence, note, versionOf, waiting, type Member } from './staff-work.ts';
import type { Visitor } from './visitor.ts';
import type { Wish } from './complaints.ts';

type Admin = Pick<Member, 'visitor'>;

/** A text of the author that only staff may read as well. */
export const reasonNote = (text = 'Знову') => note(text, 'reopening reason');
/** Why evidence is hidden: for staff only. */
export const hidingNote = (text = 'На фото видно людину') => note(text, 'hiding comment');

/** A new complaint with ready photos, which can be decided at once. */
export async function decidable(author: Visitor, unit: Unit, wish: Wish = {}, count = 2) {
  const photos = [];
  for (let index = 0; index < count; index++) {
    photos.push((await processed(author, 'resident', 'PHOTO')).id);
  }
  const id = await waiting(author, unit, { ...wish, mediaIds: photos });
  return { id, author, photos };
}
/** Taken and closed with one new photo. */
export async function resolved(executor: Admin, id: string, comment?: string): Promise<string> {
  const photo = await evidence(executor);
  await done(executor, id, 'take');
  const body = { evidenceMediaIds: [photo], ...(comment !== undefined && { comment }) };
  await done(executor, id, 'close', body);
  return photo;
}

export const moderationVersionOf = async (id: string) =>
  (
    await complaintRows<{ version: number }>(
      'SELECT moderation_version AS version FROM complaint WHERE id = $1',
      [id],
    )
  )[0]?.version ?? 0;
/** With the version of now, unless the body has one. */
export async function decide({ visitor }: Admin, id: string, body: object, expected?: number) {
  const moderationVersion = await moderationVersionOf(id);
  const path = `/staff/complaints/${id}/moderation`;
  return visitor.post(path, { moderationVersion, ...body }, expected);
}
export async function decided(admin: Admin, id: string, body: object): Promise<ModerationResult> {
  const response = await decide(admin, id, body, 200);
  return expectSchema('ModerationResult', await response.json());
}
export const choices = (photos: readonly string[], ...hidden: string[]) =>
  photos.map((id) => ({ id, hidden: hidden.includes(id) }));

/** With the version of now, unless the body has one. */
export async function reopen(author: Visitor, id: string, body: object = {}, expected?: number) {
  const wish = { version: await versionOf(id), reason: reasonNote(), ...body };
  return author.post(`/complaints/${id}/reopen`, wish, expected);
}
export async function reopened(
  author: Visitor,
  id: string,
  body: object = {},
): Promise<ReopenedComplaint> {
  const response = await reopen(author, id, body, 200);
  return expectSchema('ReopenedComplaint', await response.json());
}

export const publicPage = async (visitor: Visitor, id: string): Promise<PublicComplaint> =>
  expectSchema('PublicComplaint', await (await visitor.get(`/complaints/${id}`, 200)).json());
export const ownPage = async (author: Visitor, id: string): Promise<OwnComplaint> =>
  expectSchema('OwnComplaint', await (await author.get(`/me/complaints/${id}`, 200)).json());

/** Links are new each time, and so is the ID of the request. */
export const withoutLinks = (text: string) =>
  text.replaceAll(/"(url|expiresAt|correlationId)":"[^"]+"/g, '"$1"');

/** What a refusal says, without the ID of the request, which is always new. */
export async function refusalOf(response: Awaited<ReturnType<Visitor['get']>>) {
  const body = (await response.json()) as Record<string, unknown>;
  return { status: response.status(), body: { ...body, correlationId: null } };
}
