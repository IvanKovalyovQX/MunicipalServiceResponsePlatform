import type { MediaFactsList, MediaLinksList } from '@msrp/contracts/internal';
import { Body, Controller, HttpCode, Inject, Post } from '@nestjs/common';
import type { ComplaintFiles } from '../application/complaint-files.ts';
import { invalid } from '../application/problems.ts';
import { fitsPurpose } from '../domain/media.ts';
import { Access } from './access.ts';
import { answer } from './answer.ts';
import { oneOf, optional, readBody, uuid, uuidList, wholeNumber } from './body.ts';

export const COMPLAINT_FILES = Symbol('COMPLAINT_FILES');
/** The largest number that the database column holds. */
const resolutionNumber = (value: unknown): value is number =>
  wholeNumber(value) && value <= 2_147_483_647;
const ATTACHMENT = {
  complaintId: uuid,
  purpose: oneOf('REPORT', 'EVIDENCE'),
  resolutionNo: optional(resolutionNumber),
  mediaIds: uuidList(30),
};
const lower = (ids: readonly string[]) => ids.map((id) => id.toLowerCase());

@Controller('internal/media')
export class InternalMediaController {
  constructor(@Inject(COMPLAINT_FILES) private readonly files: ComplaintFiles) {}

  @Post('attachments')
  @HttpCode(200)
  @Access('complaint')
  async attach(@Body() body: unknown): Promise<MediaFactsList> {
    const { ownerType, ownerId, cityId, mediaIds, ...rest } = readBody(body, {
      ...ATTACHMENT,
      ownerType: oneOf('RESIDENT', 'STAFF'),
      ownerId: uuid,
      cityId: uuid,
    });
    const attachment = toAttachment(rest);
    if (!fitsPurpose(ownerType, attachment)) throw invalid('purpose');
    const owner = { type: ownerType, id: ownerId.toLowerCase() };
    const wish = { owner, cityId: cityId.toLowerCase(), attachment };
    return { items: await answer(this.files.attach(lower(mediaIds), wish)) };
  }

  @Post('releases')
  @HttpCode(204)
  @Access('complaint')
  async release(@Body() body: unknown): Promise<void> {
    const { mediaIds, ...rest } = readBody(body, ATTACHMENT);
    const attachment = toAttachment(rest);
    const isEvidence = attachment.purpose === 'EVIDENCE';
    if (isEvidence !== (attachment.resolutionNo !== null)) throw invalid('resolutionNo');
    await answer(this.files.release(lower(mediaIds), attachment));
  }

  @Post('query')
  @HttpCode(200)
  @Access('complaint')
  async query(@Body() body: unknown): Promise<MediaFactsList> {
    const { mediaIds } = readBody(body, { mediaIds: uuidList(100) });
    return { items: await answer(this.files.facts(lower(mediaIds))) };
  }

  @Post('links')
  @HttpCode(200)
  @Access('complaint')
  async links(@Body() body: unknown): Promise<MediaLinksList> {
    const fields = { complaintId: uuid, mediaIds: uuidList(100) };
    const { complaintId, mediaIds } = readBody(body, fields);
    const links = this.files.links(complaintId.toLowerCase(), lower(mediaIds));
    return { items: await answer(links) };
  }
}

interface AttachmentFields {
  readonly complaintId: string;
  readonly purpose: 'REPORT' | 'EVIDENCE';
  readonly resolutionNo?: number | undefined;
}
const toAttachment = ({ complaintId, purpose, resolutionNo }: AttachmentFields) => ({
  complaintId: complaintId.toLowerCase(),
  purpose,
  resolutionNo: resolutionNo ?? null,
});
