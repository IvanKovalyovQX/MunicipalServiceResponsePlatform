import type { ComplaintFile } from '../domain/visibility.ts';
import type { LinksById } from './complaint-view.ts';
import { logError } from './log.ts';
import { CALL_MS, type Media } from './ports.ts';

/** Only for files that the caller has found to be visible. Without media-service there are none. */
export async function readLinks(
  media: Pick<Media, 'links'>,
  complaintId: string,
  files: readonly ComplaintFile[],
): Promise<{ links: LinksById; filesUnavailable: boolean }> {
  const ids = files.filter(({ status }) => status === 'READY').map(({ id }) => id);
  if (ids.length === 0) return { links: new Map(), filesUnavailable: false };
  try {
    const links = await media.links(complaintId, ids, CALL_MS);
    return { links: new Map(links.map((it) => [it.id, it])), filesUnavailable: false };
  } catch (error) {
    logError('no links', error, { complaintId });
    return { links: new Map(), filesUnavailable: true };
  }
}
