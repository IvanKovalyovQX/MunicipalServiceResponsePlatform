import type { ModerationRequest } from './moderation.ts';

/** What a person asked for, without what the server adds. Comments are compared trimmed. */
export type StaffRequest =
  | { readonly action: 'take' }
  | { readonly action: 'release'; readonly comment?: string }
  | { readonly action: 'return'; readonly comment: string }
  | {
      readonly action: 'transfer';
      readonly categoryId: string;
      readonly districtId: string;
      readonly comment: string;
    }
  | { readonly action: 'reject'; readonly reason: string; readonly comment: string }
  | {
      readonly action: 'close';
      readonly evidenceMediaIds: readonly string[];
      readonly comment?: string;
    };

/** The payload of a stored entry of the same person, action and version. */
type Payload = Readonly<Record<string, unknown>>;

const sameComment = (stored: unknown, wanted: string | undefined) =>
  (stored ?? null) === (wanted?.trim() || null);

const sameSet = (stored: unknown, wanted: readonly string[]) =>
  Array.isArray(stored) &&
  stored.length === wanted.length &&
  stored.every((id: unknown) => typeof id === 'string' && wanted.includes(id));

/** Whether the author asks again for a reopening that was saved. */
export const isSameReopening = (reason: string, payload: Payload): boolean =>
  payload.reason === reason.trim();

/** Whether a moderator asks again for a decision that was saved. */
export function isSameDecision(request: ModerationRequest, payload: Payload): boolean {
  const saved = payload.request as Pick<ModerationRequest, 'text' | 'files'> | undefined;
  if (!saved || !sameComment(payload.comment, request.comment)) return false;
  const { text, files = [] } = request;
  const wanted = new Map(files.map(({ id, hidden }) => [id, hidden]));
  const stored = saved.files ?? [];
  return (
    saved.text === text &&
    stored.length === files.length &&
    stored.every(({ id, hidden }) => wanted.get(id) === hidden)
  );
}

/** Whether a request asks again for what was saved (spec 4.4). */
export function isSameRequest(request: StaffRequest, payload: Payload): boolean {
  if (request.action === 'take') return true;
  if (!sameComment(payload.comment, request.comment)) return false;
  switch (request.action) {
    case 'transfer': {
      const to = payload.to as { categoryId?: unknown; districtId?: unknown } | undefined;
      return to?.categoryId === request.categoryId && to.districtId === request.districtId;
    }
    case 'reject':
      return payload.reason === request.reason;
    case 'close':
      return sameSet(payload.evidenceMediaIds, request.evidenceMediaIds);
    default:
      return true;
  }
}
