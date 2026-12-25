import type { CityLimits, MediaFailure, MediaKind } from '@msrp/contracts';

/** What the picker offers. Some systems know HEIC and MOV only by the end of the name. */
export const ACCEPTED =
  'image/jpeg,image/png,image/webp,image/heic,image/heif,video/mp4,video/quicktime,video/webm,.heic,.heif,.mov';

const KINDS: Readonly<Record<string, MediaKind>> = {
  ...{ jpg: 'PHOTO', jpeg: 'PHOTO', png: 'PHOTO', webp: 'PHOTO', heic: 'PHOTO', heif: 'PHOTO' },
  ...{ mp4: 'VIDEO', quicktime: 'VIDEO', mov: 'VIDEO', webm: 'VIDEO' },
};

type LocalFile = Pick<File, 'name' | 'type' | 'size'>;

/** Only a first guess: the content decides after the upload (CMP-03). */
export function kindOf({ name, type }: LocalFile): MediaKind | null {
  const word = type === '' ? name.split('.').at(-1) : type.split('/').at(-1);
  return KINDS[word?.toLowerCase() ?? ''] ?? null;
}

export interface RefusedFile {
  readonly name: string;
  readonly reason: MediaFailure | 'TOO_MANY';
}
export interface CheckedFiles<F> {
  readonly accepted: { readonly file: F; readonly kind: MediaKind }[];
  readonly refused: RefusedFile[];
}

/** CMP-04: refuses at once what cannot succeed, one file at a time, and keeps the others. */
export function checkFiles<F extends LocalFile>(
  files: readonly F[],
  present: readonly MediaKind[],
  /** Unknown when the city is switched off. Then only the server decides about them. */
  limits: CityLimits | undefined,
): CheckedFiles<F> {
  const count = {
    PHOTO: present.filter((kind) => kind === 'PHOTO').length,
    VIDEO: present.filter((kind) => kind === 'VIDEO').length,
  };
  const most = { PHOTO: limits?.maxPhotos ?? Infinity, VIDEO: limits?.maxVideos ?? Infinity };
  const largest = {
    PHOTO: limits?.maxPhotoBytes ?? Infinity,
    VIDEO: limits?.maxVideoBytes ?? Infinity,
  };
  const result: CheckedFiles<F> = { accepted: [], refused: [] };
  for (const file of files) {
    const kind = kindOf(file);
    let reason: RefusedFile['reason'] | null = null;
    if (!kind) reason = 'UNSUPPORTED_FORMAT';
    else if (file.size === 0) reason = 'DAMAGED';
    else if (file.size > largest[kind]) reason = 'TOO_LARGE';
    else if (count[kind] >= most[kind]) reason = 'TOO_MANY';
    if (!kind || reason) {
      result.refused.push({ name: file.name, reason: reason ?? 'UNSUPPORTED_FORMAT' });
    } else {
      count[kind] += 1;
      result.accepted.push({ file, kind });
    }
  }
  return result;
}
