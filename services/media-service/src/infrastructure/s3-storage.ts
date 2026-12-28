import { createHash } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import type { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import {
  CreateBucketCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadBucketCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
  S3ServiceException,
} from '@aws-sdk/client-s3';
import { createPresignedPost } from '@aws-sdk/s3-presigned-post';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { OutageError, type Storage, type UploadForm } from '../application/ports.ts';
import { LINK_SECONDS, UPLOAD_MS } from '../domain/media.ts';
import { openResult } from './result-file.ts';

const UPLOAD_TYPE = 'application/octet-stream';
/** Somebody waits for this answer, and the gateway gives up after 5 s. */
const ANSWER_MS = 3_000;
/** Thrown inside the download to stop it; nothing is wrong with storage. */
class TooLong extends Error {}

export interface S3StorageOptions {
  readonly endpoint: string;
  /** The address in links and forms, which browsers use. */
  readonly publicEndpoint: string;
  readonly region: string;
  readonly accessKeyId: string;
  readonly secretAccessKey: string;
  readonly uploadBucket: string;
  readonly resultBucket: string;
  readonly uploadSeconds?: number;
}

const isMissing = (error: unknown) =>
  error instanceof S3ServiceException && error.$metadata.httpStatusCode === 404;

export class S3Storage implements Storage {
  private readonly client: S3Client;
  private readonly signer: S3Client;
  private isPrepared = false;

  constructor(private readonly options: S3StorageOptions) {
    const { endpoint, publicEndpoint, region, accessKeyId, secretAccessKey } = options;
    const config = {
      region,
      credentials: { accessKeyId, secretAccessKey },
      forcePathStyle: true,
      maxAttempts: 2,
      requestHandler: { connectionTimeout: 2_000, socketTimeout: 10_000 },
    };
    this.client = new S3Client({ ...config, endpoint });
    // Only signs. It never connects.
    this.signer = new S3Client({ ...config, endpoint: publicEndpoint });
  }

  async prepare(): Promise<void> {
    if (this.isPrepared) return;
    for (const Bucket of [this.options.uploadBucket, this.options.resultBucket]) {
      await this.ask(async () => {
        try {
          await this.client.send(new HeadBucketCommand({ Bucket }));
        } catch (error) {
          if (!isMissing(error)) throw error;
          await this.client.send(new CreateBucketCommand({ Bucket }));
        }
      });
    }
    this.isPrepared = true;
  }

  async uploadForm(mediaId: string, size: number): Promise<UploadForm> {
    const { uploadBucket, uploadSeconds = UPLOAD_MS / 1000 } = this.options;
    const { url, fields } = await createPresignedPost(this.signer, {
      Bucket: uploadBucket,
      Key: mediaId,
      Fields: { 'Content-Type': UPLOAD_TYPE },
      Conditions: [
        ['eq', '$Content-Type', UPLOAD_TYPE],
        ['content-length-range', size, size],
      ],
      Expires: uploadSeconds,
    });
    return { url, fields };
  }

  hasUpload(mediaId: string): Promise<boolean> {
    return this.ask(async () => {
      try {
        const upload = { Bucket: this.options.uploadBucket, Key: mediaId };
        const abortSignal = AbortSignal.timeout(ANSWER_MS);
        await this.client.send(new HeadObjectCommand(upload), { abortSignal });
        return true;
      } catch (error) {
        if (isMissing(error)) return false;
        throw error;
      }
    });
  }

  download(mediaId: string, path: string, limit: number, signal: AbortSignal) {
    return this.ask(async () => {
      const command = new GetObjectCommand({ Bucket: this.options.uploadBucket, Key: mediaId });
      const { Body } = await this.client.send(command, { abortSignal: signal });
      const hash = createHash('sha256');
      let length = 0;
      try {
        await pipeline(
          Body as Readable,
          async function* (source: AsyncIterable<Buffer>) {
            for await (const chunk of source) {
              length += chunk.length;
              if (length > limit) throw new TooLong();
              hash.update(chunk);
              yield chunk;
            }
          },
          createWriteStream(path),
          { signal },
        );
      } catch (error) {
        if (error instanceof TooLong) return { checksum: '', isTooLong: true };
        throw error;
      }
      return { checksum: hash.digest('hex'), isTooLong: false };
    }, signal);
  }

  async store(key: string, path: string, contentType: string): Promise<void> {
    const { handle, size } = await openResult(path);
    try {
      await this.ask(() =>
        this.client.send(
          new PutObjectCommand({
            Bucket: this.options.resultBucket,
            Key: key,
            // No byte more than was announced, also when something still writes to the file.
            Body: handle.createReadStream({ autoClose: false, end: size - 1 }),
            ContentLength: size,
            ContentType: contentType,
          }),
        ),
      );
    } finally {
      await handle.close();
    }
  }

  deleteUpload(mediaId: string): Promise<void> {
    return this.delete(this.options.uploadBucket, mediaId);
  }

  deleteResult(key: string): Promise<void> {
    return this.delete(this.options.resultBucket, key);
  }

  async deleteResults(prefix: string): Promise<void> {
    for await (const keys of this.keys(this.options.resultBucket, prefix)) {
      for (const key of keys) await this.deleteResult(key);
    }
  }

  uploadKeys = () => this.keys(this.options.uploadBucket);
  resultKeys = () => this.keys(this.options.resultBucket);

  link(key: string, now: Date): Promise<string> {
    const command = new GetObjectCommand({
      Bucket: this.options.resultBucket,
      Key: key,
      // Signed into the link, so it also covers files that are already stored. Without it a
      // browser could show its own copy after the link has ended (PRV-06).
      ResponseCacheControl: 'no-store',
    });
    return getSignedUrl(this.signer, command, { expiresIn: LINK_SECONDS, signingDate: now });
  }

  private async delete(Bucket: string, Key: string): Promise<void> {
    await this.ask(() => this.client.send(new DeleteObjectCommand({ Bucket, Key })));
  }

  private async *keys(Bucket: string, Prefix?: string): AsyncGenerator<string[]> {
    let ContinuationToken: string | undefined;
    do {
      const command = new ListObjectsV2Command({ Bucket, Prefix, ContinuationToken });
      const page = await this.ask(() => this.client.send(command));
      yield (page.Contents ?? []).flatMap(({ Key }) => Key ?? []);
      ContinuationToken = page.NextContinuationToken;
    } while (ContinuationToken);
  }

  /** Everything except an answer about this very object counts as an outage. */
  private async ask<T>(work: () => Promise<T>, signal?: AbortSignal): Promise<T> {
    try {
      return await work();
    } catch (error) {
      if (signal?.aborted || isMissing(error)) throw error;
      throw new OutageError('storage', error);
    }
  }
}
