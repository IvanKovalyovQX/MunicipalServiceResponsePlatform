import type { MediaItem, UnattachedMediaPage, UploadTicket } from '@msrp/contracts';
import { parsePageRequest, parseUuid } from '@msrp/service-kit';
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import type { Uploads } from '../application/uploads.ts';
import { Access, CurrentUploader, type Uploader } from './access.ts';
import { answer } from './answer.ts';
import { oneOf, readBody, uuid, wholeNumber } from './body.ts';

export const UPLOADS = Symbol('UPLOADS');
const FILE = { kind: oneOf('PHOTO', 'VIDEO'), size: wholeNumber };

/** Files of residents. The city is the one where the problem is. */
@Controller('api/v1/media')
export class MediaController {
  constructor(@Inject(UPLOADS) private readonly uploads: Uploads) {}

  @Get()
  @Access('resident')
  list(
    @CurrentUploader() { owner }: Uploader,
    @Query() query: Record<string, unknown>,
  ): Promise<UnattachedMediaPage> {
    return answer(this.uploads.list(owner, parsePageRequest(query)));
  }

  @Post('uploads')
  @Access('resident')
  request(@CurrentUploader() { owner }: Uploader, @Body() body: unknown): Promise<UploadTicket> {
    return answer(this.uploads.request(owner, readBody(body, { ...FILE, cityId: uuid })));
  }

  @Post(':id/complete')
  @HttpCode(200)
  @Access('resident')
  complete(@CurrentUploader() { owner }: Uploader, @Param('id') id: string): Promise<MediaItem> {
    return answer(this.uploads.complete(owner, parseUuid('id', id)));
  }

  @Get(':id')
  @Access('resident')
  get(@CurrentUploader() { owner }: Uploader, @Param('id') id: string): Promise<MediaItem> {
    return answer(this.uploads.get(owner, parseUuid('id', id)));
  }

  @Delete(':id')
  @HttpCode(204)
  @Access('resident')
  remove(@CurrentUploader() { owner }: Uploader, @Param('id') id: string): Promise<void> {
    return answer(this.uploads.remove(owner, parseUuid('id', id)));
  }
}

/** Evidence of executors. The city is the one of the account. */
@Controller('api/v1/staff/media')
export class StaffMediaController {
  constructor(@Inject(UPLOADS) private readonly uploads: Uploads) {}

  @Get()
  @Access('staff')
  list(
    @CurrentUploader() { owner }: Uploader,
    @Query() query: Record<string, unknown>,
  ): Promise<UnattachedMediaPage> {
    return answer(this.uploads.list(owner, parsePageRequest(query)));
  }

  @Post('uploads')
  @Access('staff')
  request(@CurrentUploader() uploader: Uploader, @Body() body: unknown): Promise<UploadTicket> {
    const { owner, cityId } = uploader;
    return answer(this.uploads.request(owner, { ...readBody(body, FILE), cityId: cityId ?? '' }));
  }

  @Post(':id/complete')
  @HttpCode(200)
  @Access('staff')
  complete(@CurrentUploader() { owner }: Uploader, @Param('id') id: string): Promise<MediaItem> {
    return answer(this.uploads.complete(owner, parseUuid('id', id)));
  }

  @Get(':id')
  @Access('staff')
  get(@CurrentUploader() { owner }: Uploader, @Param('id') id: string): Promise<MediaItem> {
    return answer(this.uploads.get(owner, parseUuid('id', id)));
  }

  @Delete(':id')
  @HttpCode(204)
  @Access('staff')
  remove(@CurrentUploader() { owner }: Uploader, @Param('id') id: string): Promise<void> {
    return answer(this.uploads.remove(owner, parseUuid('id', id)));
  }
}
