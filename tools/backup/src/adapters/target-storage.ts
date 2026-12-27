import { Readable } from 'node:stream';
import {
  CreateBucketCommand,
  DeleteBucketPolicyCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  ListObjectsV2Command,
  PutBucketPolicyCommand,
  PutObjectCommand,
  S3Client,
  S3ServiceException,
} from '@aws-sdk/client-s3';
import { publicReadPolicy, type ObjectHeaders } from '../domain/content-types.ts';
import type { ObjectId } from '../domain/manifest.ts';
import type { Source } from '../domain/settings.ts';
import { measure, type Measured } from './sealed-files.ts';

const ATTEMPTS = 3;

/** The storage that a restore fills. Only a restore writes; everything else uses ObjectStorage. */
export class TargetStorage {
  private readonly client: S3Client;

  constructor(
    { endpoint, region, accessKeyId, secretAccessKey }: Source['storage'],
    private readonly signal: AbortSignal,
  ) {
    this.client = new S3Client({
      ...{ endpoint, region, forcePathStyle: true },
      credentials: { accessKeyId, secretAccessKey },
      // A stream cannot be sent twice, so `put` tries again itself.
      ...{ maxAttempts: 1, requestChecksumCalculation: 'WHEN_REQUIRED' as const },
      requestHandler: { connectionTimeout: 5_000, socketTimeout: 60_000 },
    });
  }

  /** Everything in a bucket. Nothing when there is no such bucket. */
  async objects(bucket: string): Promise<ObjectId[]> {
    const found: ObjectId[] = [];
    let next: string | undefined;
    try {
      do {
        const page = await this.client.send(
          new ListObjectsV2Command({ Bucket: bucket, ContinuationToken: next }),
          this.options,
        );
        found.push(
          ...(page.Contents ?? []).flatMap(({ Key }) => (Key ? [{ bucket, key: Key }] : [])),
        );
        next = page.NextContinuationToken;
      } while (next);
      return found;
    } catch (error) {
      if (error instanceof S3ServiceException && error.name === 'NoSuchBucket') return [];
      throw error;
    }
  }

  /** A bucket that is there already loses what it allowed before. */
  async makeBucket(bucket: string, { isPublic = false } = {}): Promise<void> {
    await this.client
      .send(new CreateBucketCommand({ Bucket: bucket }), this.options)
      .catch((error: unknown) => {
        const isOurs = error instanceof Error && error.name === 'BucketAlreadyOwnedByYou';
        if (!isOurs) throw error;
      });
    if (!isPublic) {
      await this.client.send(new DeleteBucketPolicyCommand({ Bucket: bucket }), this.options);
      return;
    }
    const Policy = publicReadPolicy(bucket);
    await this.client.send(new PutBucketPolicyCommand({ Bucket: bucket, Policy }), this.options);
  }

  /** `open` starts the content from its beginning, once for each attempt. */
  async put(
    { bucket, key }: ObjectId,
    open: () => AsyncIterable<Buffer>,
    size: number,
    { contentType, cacheControl }: ObjectHeaders,
  ): Promise<void> {
    for (let attempt = 1; ; attempt++) {
      const Body = Readable.from(open(), { objectMode: false });
      try {
        await this.client.send(
          new PutObjectCommand({
            ...{ Bucket: bucket, Key: key, Body, ContentLength: size },
            ...{ ContentType: contentType, CacheControl: cacheControl },
          }),
          this.options,
        );
        return;
      } catch (error) {
        this.signal.throwIfAborted();
        if (attempt === ATTEMPTS) throw error;
      } finally {
        Body.destroy();
      }
    }
  }

  /** What storage gives back now. */
  async measure({ bucket, key }: ObjectId): Promise<Measured> {
    const { Body } = await this.client.send(
      new GetObjectCommand({ Bucket: bucket, Key: key }),
      this.options,
    );
    return measure(Body as Readable as AsyncIterable<Buffer>);
  }

  remove = ({ bucket, key }: ObjectId) =>
    this.client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }), this.options);

  close = () => this.client.destroy();

  private get options() {
    return { abortSignal: this.signal };
  }
}
