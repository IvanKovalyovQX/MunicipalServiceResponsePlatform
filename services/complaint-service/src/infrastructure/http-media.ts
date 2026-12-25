import type { Problem } from '@msrp/contracts';
import type {
  AttachRequest,
  MediaFacts,
  MediaFactsList,
  MediaLinks,
  MediaLinksList,
  MediaLinksRequest,
  MediaQuery,
  ReleaseRequest,
} from '@msrp/contracts/internal';
import { SERVICE_TOKEN_HEADER } from '@msrp/service-kit';
import type { Attachment, AttachRefusal, AttachWish, Media } from '../application/ports.ts';
import { call, type Reply } from './http-call.ts';

export class HttpMedia implements Media {
  constructor(
    private readonly baseUrl: string,
    private readonly token: string,
  ) {}

  async facts(ids: readonly string[], limitMs: number): Promise<MediaFacts[]> {
    const request: MediaQuery = { mediaIds: [...ids] };
    const { body } = await this.post('query', request, limitMs, [200]);
    return (body as MediaFactsList).items;
  }

  async attach(wish: AttachWish, limitMs: number): Promise<MediaFacts[] | AttachRefusal> {
    const { attachment, ownerId, cityId, mediaIds } = wish;
    const request: AttachRequest = {
      ...attachment,
      ...{ ownerType: attachment.purpose === 'EVIDENCE' ? 'STAFF' : 'RESIDENT', ownerId, cityId },
      mediaIds: [...mediaIds],
    };
    const reply = await this.post('attachments', request, limitMs, [200, 400, 404, 409]);
    if (reply.status === 200) return (reply.body as MediaFactsList).items;
    const position = /^mediaIds\[(\d+)\]$/.exec((reply.body as Problem | null)?.detail ?? '');
    return { position: position ? Number(position[1]) : null };
  }

  async release(attachment: Attachment, ids: readonly string[], limitMs: number): Promise<void> {
    const request: ReleaseRequest = { ...attachment, mediaIds: [...ids] };
    await this.post('releases', request, limitMs, [204]);
  }

  async links(complaintId: string, ids: readonly string[], limitMs: number) {
    const request: MediaLinksRequest = { complaintId, mediaIds: [...ids] };
    const { body } = await this.post('links', request, limitMs, [200]);
    return (body as MediaLinksList).items satisfies MediaLinks[];
  }

  private post(path: string, body: object, limitMs: number, accept: number[]): Promise<Reply> {
    return call(`${this.baseUrl}/internal/media/${path}`, {
      ...{ dependency: 'media', limitMs, accept, body },
      headers: { [SERVICE_TOKEN_HEADER]: this.token },
    });
  }
}
