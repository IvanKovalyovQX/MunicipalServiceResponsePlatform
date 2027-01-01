export interface ObjectHeaders {
  readonly contentType: string;
  readonly cacheControl?: string;
}

/** The same as in services/geo-service/src/map-import/tiles.ts. */
export const MAP_HEADERS: ObjectHeaders = {
  contentType: 'application/vnd.pmtiles',
  cacheControl: 'public, max-age=31536000, immutable',
};
/** Media-service writes every photo and preview as JPEG and every video as MP4. */
export const mediaHeaders = (kind: 'PHOTO' | 'VIDEO', isPreview: boolean): ObjectHeaders => ({
  contentType: kind === 'VIDEO' && !isPreview ? 'video/mp4' : 'image/jpeg',
});

export const publicReadPolicy = (bucket: string) =>
  JSON.stringify({
    Version: '2012-10-17',
    Statement: [
      {
        Effect: 'Allow',
        Principal: '*',
        Action: 's3:GetObject',
        Resource: `arn:aws:s3:::${bucket}/*`,
      },
    ],
  });
