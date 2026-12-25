import type { OwnComplaintFile } from '@msrp/contracts';
import { useTranslation, type TFunction } from '@msrp/i18n';
import { useState } from 'react';
import styles from './complaints.module.css';

/** Files of the resident have a state as well. Public ones are always ready. */
export type ShownFile = Pick<OwnComplaintFile, 'kind' | 'preview' | 'file'> &
  Partial<Pick<OwnComplaintFile, 'status' | 'reason' | 'isHidden'>>;

export interface MediaGalleryProps {
  readonly label: string;
  readonly files: readonly ShownFile[];
  /** Stands at the files that the public does not see. */
  readonly hiddenMark?: string;
}

/** A photo has its place among the photos of a list, and there is one video. */
export function fileName(
  t: TFunction,
  files: readonly Pick<ShownFile, 'kind'>[],
  file: Pick<ShownFile, 'kind'>,
): string {
  if (file.kind === 'VIDEO') return t('complaint.video');
  const photos = files.filter(({ kind }) => kind === 'PHOTO');
  return t('complaint.photo', { number: photos.indexOf(file) + 1, total: photos.length });
}

/** Photos open in full size in a new tab. Videos play in place, never by themselves. */
export function MediaGallery({ label, files, hiddenMark }: MediaGalleryProps) {
  const { t } = useTranslation();
  if (files.length === 0) return null;
  return (
    <ul className={styles.gallery} aria-label={label}>
      {files.map((file, index) => {
        const { kind, preview, status, reason } = file;
        const name = fileName(t, files, file);
        const isWide = kind === 'VIDEO' && file.file;
        return (
          // Files have no ID here, and their order never changes.
          <li key={index} className={isWide ? styles.wide : undefined}>
            {!file.file && (
              <>
                <span>{name}</span>
                {status === 'FAILED' && (
                  <p className={styles.failed}>
                    {t(`report.failure.${reason ?? 'PROCESSING_FAILED'}`)}
                  </p>
                )}
                {(status === 'PROCESSING' || status === 'UPLOADING') && (
                  <p className={styles.note}>{t('report.state.processing')}</p>
                )}
              </>
            )}
            {file.file && kind === 'PHOTO' && (
              <a href={file.file.url} target="_blank" rel="noreferrer">
                <img
                  className={styles.photo}
                  src={(preview ?? file.file).url}
                  alt={name}
                  loading="lazy"
                />
              </a>
            )}
            {file.file && kind === 'VIDEO' && (
              <Video url={file.file.url} poster={preview?.url} name={name} />
            )}
            {file.isHidden && hiddenMark && <p className={styles.mark}>{hiddenMark}</p>}
          </li>
        );
      })}
    </ul>
  );
}

interface VideoProps {
  readonly url: string;
  readonly poster?: string;
  readonly name: string;
}
/**
 * Links are renewed while the page is open. A video that somebody watches keeps the old one until
 * it stops working, and then goes on from the same place.
 */
function Video({ url, poster, name }: VideoProps) {
  const [used, setUsed] = useState<{ url: string; from: number }>();
  const source = used?.url ?? url;
  return (
    <video
      className={styles.video}
      src={source}
      poster={poster}
      aria-label={name}
      preload="none"
      controls
      playsInline
      onPlay={() => setUsed((current) => current ?? { url, from: 0 })}
      onError={({ currentTarget }) => {
        if (source !== url) setUsed({ url, from: currentTarget.currentTime });
      }}
      onLoadedMetadata={({ currentTarget }) => {
        if (used?.from) currentTarget.currentTime = used.from;
      }}
    />
  );
}
