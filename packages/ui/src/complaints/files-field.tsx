import type { CityLimits, MediaKind, UnattachedMedia } from '@msrp/contracts';
import { toLocale, useTranslation, type TFunction } from '@msrp/i18n';
import { useId, useRef, useState } from 'react';
import { Alert } from '../alert.tsx';
import { Loaded, type Loadable } from '../app/loadable.tsx';
import { problemText } from '../app/problem-text.ts';
import { Button, buttonClass } from '../button.tsx';
import form from '../form.module.css';
import { Actions } from '../layout.tsx';
import { formatMoment } from './dates.ts';
import type { DraftFile, FileState } from './draft-files.ts';
import { ACCEPTED, checkFiles, type RefusedFile } from './file-check.ts';
import styles from './complaints.module.css';

interface AnyFile {
  readonly key?: string;
  readonly id: string | null;
  readonly kind: MediaKind;
}
/** `Photo 2 of 3` for files whose name nobody knows any more. */
function positionName(t: TFunction, files: readonly AnyFile[], file: AnyFile): string {
  if (file.kind === 'VIDEO') return t('complaint.video');
  const photos = files.filter(({ kind }) => kind === 'PHOTO');
  const index = photos.findIndex(({ key, id }) => key === file.key && id === file.id);
  return t('complaint.photo', { number: index + 1, total: photos.length });
}
export const nameOf = (t: TFunction, files: readonly DraftFile[], file: DraftFile): string =>
  file.name ?? positionName(t, files, file);

function stateText(t: TFunction, state: FileState): string {
  switch (state.status) {
    case 'UPLOADING':
      return t('report.state.uploading', { percent: state.percent });
    case 'UPLOAD_FAILED':
      return t(state.isFull ? 'report.noPlaces' : 'report.state.uploadFailed');
    case 'PROCESSING':
      return t(state.isStalled ? 'queue.stillProcessing' : 'report.state.processing');
    case 'READY':
      return t('report.state.ready');
    case 'FAILED':
      return t(`report.failure.${state.reason}`);
  }
}

export interface FilesFieldProps {
  /** Instead of the name for the files of a complaint. */
  readonly label?: string;
  readonly files: readonly DraftFile[];
  /** Unknown when the city is switched off. */
  readonly limits: CityLimits | undefined;
  readonly error?: string;
  readonly onAdd: (files: { file: File; kind: MediaKind }[]) => void;
  readonly onRemove: (key: string) => void;
  readonly onRetry: (key: string) => void;
  /** For a file whose processing takes too long. */
  readonly onCheckAgain?: (key: string) => void;
  /** After a removal the focus goes to the next file instead of the button for choosing. */
  readonly staysInList?: boolean;
  /** Every file has its own edge, and on a phone the button for choosing is as wide as the form. */
  readonly cards?: boolean;
}

/** Choosing photos and videos, and what happens to each of them. */
export function FilesField(props: FilesFieldProps) {
  const { files, limits, error, cards = false, onAdd, onRemove, onRetry } = props;
  const { t } = useTranslation();
  const id = useId();
  const picker = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const label = props.label ?? t('report.files');
  const described = [limits && `${id}-limits`, error && `${id}-error`].filter(Boolean).join(' ');
  const [refused, setRefused] = useState<readonly RefusedFile[]>([]);
  const megabytes = (bytes: number) => Math.floor(bytes / 1_048_576);
  const choose = (chosen: readonly File[]) => {
    const present = files.map(({ kind }) => kind);
    const checked = checkFiles(chosen, present, limits);
    setRefused(checked.refused);
    if (checked.accepted.length > 0) onAdd(checked.accepted);
  };
  return (
    <fieldset className={form.group}>
      <legend>{label}</legend>
      {limits && (
        <p id={`${id}-limits`} className={form.hint}>
          {t('report.limits', {
            photos: limits.maxPhotos,
            photoMb: megabytes(limits.maxPhotoBytes),
            videos: limits.maxVideos,
            videoMb: megabytes(limits.maxVideoBytes),
          })}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className={form.fieldError}>
          {error}
        </p>
      )}
      <label
        className={`${buttonClass('secondary')} ${styles.picker} ${cards ? styles.widePicker : ''}`}
      >
        <span>{t('report.choose')}</span>
        <input
          ref={picker}
          type="file"
          name="files"
          multiple
          accept={ACCEPTED}
          aria-describedby={described || undefined}
          aria-invalid={error ? true : undefined}
          data-invalid={error ? true : undefined}
          onChange={({ target }) => {
            choose([...(target.files ?? [])]);
            // Otherwise choosing the same file again would change nothing.
            target.value = '';
          }}
        />
      </label>
      {refused.length > 0 && (
        <Alert kind="error">
          {refused.map(({ name, reason }, index) => (
            <span key={index}>
              {reason === 'TOO_MANY'
                ? t('report.tooMany', { name })
                : `${name}: ${t(`report.failure.${reason}`)}`}
            </span>
          ))}
        </Alert>
      )}
      <Changes files={files} />
      {files.length > 0 && (
        <ul ref={list} className={`${styles.list} ${cards ? styles.cards : ''}`} aria-label={label}>
          {files.map((file, index) => (
            <FileRow
              key={file.key}
              file={file}
              name={nameOf(t, files, file)}
              onRemove={() => {
                // The button will be gone, and nothing below should get its click.
                const rows = list.current?.querySelectorAll<HTMLElement>('[data-file]');
                const next = props.staysInList && (rows?.[index + 1] ?? rows?.[index - 1]);
                (next || picker.current)?.focus();
                onRemove(file.key);
              }}
              onRetry={() => onRetry(file.key)}
              onCheckAgain={props.onCheckAgain && (() => props.onCheckAgain?.(file.key))}
            />
          ))}
        </ul>
      )}
    </fieldset>
  );
}

interface FileRowProps {
  readonly file: DraftFile;
  readonly name: string;
  readonly onRemove: () => void;
  readonly onRetry: () => void;
  readonly onCheckAgain?: () => void;
}
function FileRow({ file: { state }, name, onRemove, onRetry, onCheckAgain }: FileRowProps) {
  const { t } = useTranslation();
  const id = useId();
  const title = useRef<HTMLDivElement>(null);
  const isFailed = state.status === 'FAILED' || state.status === 'UPLOAD_FAILED';
  const preview = state.status === 'READY' ? state.preview : undefined;
  return (
    <li className={preview ? styles.file : undefined}>
      <div>
        <div id={id} ref={title} tabIndex={-1} data-file>
          {name}
        </div>
        <div className={isFailed ? styles.failed : styles.note}>{stateText(t, state)}</div>
      </div>
      {preview && <img className={styles.thumbnail} src={preview} alt="" />}
      <Actions>
        {state.status === 'UPLOAD_FAILED' && (
          <Button
            variant="secondary"
            describedBy={id}
            onClick={() => {
              // The button disappears.
              title.current?.focus();
              onRetry();
            }}
          >
            {t('report.tryAgain')}
          </Button>
        )}
        {state.status === 'PROCESSING' && state.isStalled && onCheckAgain && (
          <Button
            variant="secondary"
            describedBy={id}
            onClick={() => {
              title.current?.focus();
              onCheckAgain();
            }}
          >
            {t('queue.checkAgain')}
          </Button>
        )}
        <Button variant="secondary" describedBy={id} onClick={onRemove}>
          {t('report.remove')}
        </Button>
      </Actions>
    </li>
  );
}

/** Tells screen readers when a file gets another state, but not every percent. */
function Changes({ files }: { files: readonly DraftFile[] }) {
  const { t } = useTranslation();
  const [known, setKnown] = useState<readonly DraftFile[]>([]);
  const [news, setNews] = useState<readonly DraftFile[]>([]);
  if (known !== files) {
    const kindOfState = (state: FileState) =>
      state.status === 'PROCESSING' && state.isStalled ? 'STALLED' : state.status;
    const before = new Map(known.map(({ key, state }) => [key, kindOfState(state)]));
    const changed = files.filter(({ key, state }) => before.get(key) !== kindOfState(state));
    setKnown(files);
    if (changed.length > 0) setNews(changed);
  }
  return (
    <div role="status" className={form.announcement}>
      {news.map((file) => `${nameOf(t, files, file)}: ${stateText(t, file.state)}`).join('. ')}
    </div>
  );
}

export interface EarlierFilesProps {
  readonly value: Loadable<readonly UnattachedMedia[]>;
  readonly cityId: string;
  readonly timeZone: string;
  /** How many more of each kind the complaint can have. */
  readonly room: Readonly<Record<MediaKind, number>>;
  /** Every file has its own edge. */
  readonly cards?: boolean;
  readonly onAdd: (item: UnattachedMedia) => void;
  readonly onRemove: (item: UnattachedMedia) => Promise<unknown>;
}

/** Files that were uploaded before and never sent, for example before signing in again (DF-11). */
export function EarlierFiles(props: EarlierFilesProps) {
  const { value, cityId, timeZone, room, cards = false, onAdd, onRemove } = props;
  const { t, i18n } = useTranslation();
  const id = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  const [failure, setFailure] = useState<unknown>();
  if (value.status === 'loading') return null;
  if (value.status === 'ready' && value.data.length === 0 && failure === undefined) return null;
  const locale = toLocale(i18n.language);
  const remove = async (item: UnattachedMedia) => {
    setFailure(undefined);
    heading.current?.focus();
    await onRemove(item).catch(setFailure);
  };
  return (
    <section className={styles.block}>
      <h3 ref={heading} tabIndex={-1}>
        {t('report.earlier')}
      </h3>
      {failure !== undefined && <Alert kind="error">{problemText(t, failure)}</Alert>}
      <Loaded value={value}>
        {(items) => (
          <ul
            className={`${styles.list} ${cards ? styles.cards : ''}`}
            aria-label={t('report.earlier')}
          >
            {items.map((item) => {
              const { status, reason, preview, expiresAt } = item;
              const isHere = item.cityId === cityId;
              const isUsable = status === 'READY' || status === 'PROCESSING';
              const state: FileState =
                status === 'FAILED'
                  ? { status, reason: reason ?? 'PROCESSING_FAILED' }
                  : status === 'UPLOADING'
                    ? { status: 'UPLOAD_FAILED', isFull: false }
                    : { status };
              return (
                <li key={item.id} className={preview ? styles.file : undefined}>
                  <div id={`${id}-${item.id}`}>
                    <div>{positionName(t, items, item)}</div>
                    <div className={isUsable ? styles.note : styles.failed}>
                      {stateText(t, state)}
                    </div>
                    {expiresAt && (
                      <div className={styles.note}>
                        {t('report.expires', { time: formatMoment(expiresAt, timeZone, locale) })}
                      </div>
                    )}
                    {!isHere && <div className={styles.note}>{t('report.otherCity')}</div>}
                  </div>
                  {preview && <img className={styles.thumbnail} src={preview.url} alt="" />}
                  <Actions>
                    {isHere && isUsable && room[item.kind] > 0 && (
                      <Button
                        variant="secondary"
                        describedBy={`${id}-${item.id}`}
                        onClick={() => {
                          heading.current?.focus();
                          onAdd(item);
                        }}
                      >
                        {t('report.add')}
                      </Button>
                    )}
                    <Button
                      variant="secondary"
                      describedBy={`${id}-${item.id}`}
                      onClick={() => void remove(item)}
                    >
                      {t('report.remove')}
                    </Button>
                  </Actions>
                </li>
              );
            })}
          </ul>
        )}
      </Loaded>
    </section>
  );
}
