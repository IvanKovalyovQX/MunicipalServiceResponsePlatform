import type { Readable } from 'node:stream';
import {
  GetObjectCommand,
  HeadObjectCommand,
  S3Client,
  S3ServiceException,
} from '@aws-sdk/client-s3';
import type { ObjectId } from '../domain/manifest.ts';
import type { Source } from '../domain/settings.ts';

const hasStatus = (error: unknown, status: number) =>
  error instanceof S3ServiceException && error.$metadata.httpStatusCode === status;

export interface StoredObject extends ObjectId {
  readonly size: number;
  readonly tag: string;
}

/** Only reads. */
export class ObjectStorage {
  private readonly client: S3Client;

  constructor(
    { endpoint, region, accessKeyId, secretAccessKey }: Source['storage'],
    private readonly signal: AbortSignal,
  ) {
    this.client = new S3Client({
      ...{ endpoint, region, forcePathStyle: true, maxAttempts: 3 },
      credentials: { accessKeyId, secretAccessKey },
      requestHandler: { connectionTimeout: 5_000, socketTimeout: 60_000 },
    });
  }

  /** Null when there is no such object. */
  async find({ bucket, key }: ObjectId): Promise<StoredObject | null> {
    try {
      const command = new HeadObjectCommand({ Bucket: bucket, Key: key });
      const { ContentLength, ETag } = await this.client.send(command, this.options);
      return { bucket, key, size: ContentLength ?? 0, tag: ETag ?? '' };
    } catch (error) {
      if (hasStatus(error, 404)) return null;
      throw error;
    }
  }

  /** The bytes that `find` described. Null when the object is gone or was replaced meanwhile. */
  async read({ bucket, key, tag }: StoredObject): Promise<AsyncIterable<Buffer> | null> {
    try {
      const command = new GetObjectCommand({ Bucket: bucket, Key: key, IfMatch: tag });
      const { Body } = await this.client.send(command, this.options);
      return Body as Readable as AsyncIterable<Buffer>;
    } catch (error) {
      if (hasStatus(error, 404) || hasStatus(error, 412)) return null;
      throw error;
    }
  }

  close = () => this.client.destroy();

  private get options() {
    return { abortSignal: this.signal };
  }
}
