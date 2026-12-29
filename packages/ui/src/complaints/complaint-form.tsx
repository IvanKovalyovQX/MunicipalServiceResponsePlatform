import type { Category, CityLimits, MediaKind, UnattachedMedia } from '@msrp/contracts';
import { toLocale, useTranslation } from '@msrp/i18n';
import { useEffect, useState, type ReactNode } from 'react';
import { Alert } from '../alert.tsx';
import { Form } from '../app/form.tsx';
import type { Loadable } from '../app/loadable.tsx';
import { useForm } from '../app/use-form.ts';
import { Button } from '../button.tsx';
import { Dialog } from '../dialog.tsx';
import { RadioGroup, TextField } from '../fields.tsx';
import { ApiError } from '../http.ts';
import { Actions } from '../layout.tsx';
import { StateMessage } from '../state-message.tsx';
import { formatMoment } from './dates.ts';
import type { DraftFile } from './draft-files.ts';
import { EarlierFiles, FilesField, nameOf } from './files-field.tsx';
import {
  failureOf,
  FIELDS,
  findProblems,
  isStillTrue,
  lengthOf,
  refusedFields,
  type FilesProblem,
  type ReportValue,
} from './form-problem.ts';

export interface ComplaintFormProps {
  readonly categories: readonly Category[];
  readonly limits: CityLimits;
  /** Reads them again: they may have been lowered since the form was opened. */
  readonly onReadLimits: () => Promise<CityLimits>;
  readonly cityId: string;
  readonly timeZone: string;
  readonly value: ReportValue;
  readonly onChange: (change: Partial<ReportValue>) => void;
  readonly files: readonly DraftFile[];
  readonly onAddFiles: (files: { file: File; kind: MediaKind }[]) => void;
  readonly onRemoveFile: (key: string) => void;
  readonly onRetryFile: (key: string) => void;
  readonly earlier: Loadable<readonly UnattachedMedia[]>;
  readonly onAddEarlier: (item: UnattachedMedia) => void;
  readonly onRemoveEarlier: (item: UnattachedMedia) => Promise<unknown>;
  /** Known complaints about the same problem, for the chosen category. */
  readonly similar?: ReactNode;
  /** The session has ended while the form was open. */
  readonly isSignedOut?: boolean;
  /** Leads to signing in and back. */
  readonly signIn: ReactNode;
  /** Leads to the own complaints. */
  readonly mine: ReactNode;
  /** Rejects with the answer of the server. */
  readonly onSubmit: (mediaIds: string[]) => Promise<void>;
}

const FILE_TEXT = {
  uploading: 'report.error.fileUploading',
  failed: 'report.error.fileFailed',
  unavailable: 'report.error.fileUnavailable',
  tooMany: 'report.tooMany',
} as const;

/** A new complaint about one object. What is typed lives with the caller. */
export function ComplaintForm(props: ComplaintFormProps) {
  const { categories, limits, cityId, timeZone, value, onChange, files } = props;
  const { t, i18n } = useTranslation();
  const locale = toLocale(i18n.language);
  const form = useForm(FIELDS);
  const [filesProblem, setFilesProblem] = useState<FilesProblem>();
  const enabled = categories.filter((category) => category.enabled);
  const { reasons, pending, ref } = form;
  useEffect(() => {
    // The control has just taken the focus. Its message can stand above it, out of sight.
    const wrong = ref.current?.querySelector('[data-invalid]');
    const id = wrong?.getAttribute('aria-describedby')?.split(' ').at(-1);
    if (id) document.getElementById(id)?.scrollIntoView({ block: 'nearest' });
  }, [reasons, ref]);

  const submit = () => {
    if (pending) return;
    const problems = findProblems(value, files);
    setFilesProblem(problems.files);
    void form.submit(problems.reasons, async () => {
      try {
        await props.onSubmit(files.flatMap(({ id }) => id ?? []));
      } catch (error) {
        const isLimit = error instanceof ApiError && error.code === 'MEDIA_LIMIT_EXCEEDED';
        const present = isLimit ? await props.onReadLimits().catch(() => limits) : limits;
        const refused = refusedFields(error, files, present);
        if (!refused || !(error instanceof ApiError)) throw error;
        setFilesProblem(refused.files);
        const errors = Object.entries(refused.reasons).map(([field, reason]) => ({
          ...{ field, reason },
        }));
        throw new ApiError(error.status, error.code, { errors });
      }
    });
  };

  const sessionEnded = (
    <>
      <span>{t('problem.sessionEnded')}</span>
      {props.signIn}
    </>
  );
  const failureText = (error: unknown): ReactNode => {
    // Also after an older failure: without signing in nothing else can be done.
    if (props.isSignedOut) return sessionEnded;
    const failure = failureOf(error, new Date());
    switch (failure.kind) {
      case 'signedOut':
        return sessionEnded;
      case 'reused':
        return (
          <>
            <span>{t('report.error.reused')}</span>
            {props.mine}
          </>
        );
      case 'dailyLimit':
        return t('report.error.dailyLimit', {
          time: formatMoment(failure.until, timeZone, locale),
        });
      default:
        return t(`report.error.${failure.kind}`);
    }
  };

  let filesError: string | undefined;
  if (reasons.mediaIds && filesProblem && isStillTrue(filesProblem, files)) {
    filesError =
      filesProblem.kind === 'none'
        ? t('report.error.files')
        : t(FILE_TEXT[filesProblem.kind], { name: nameOf(t, files, filesProblem.file) });
  }
  const categoryError =
    reasons.categoryId &&
    t(
      reasons.categoryId === 'REQUIRED' ? 'report.error.category' : 'report.error.categoryDisabled',
    );
  const count = (kind: MediaKind) => files.filter((file) => file.kind === kind).length;

  if (enabled.length === 0) {
    return <StateMessage kind="empty" text={t('report.error.noCategories')} />;
  }
  return (
    <Form form={form} onSubmit={submit} failureText={failureText}>
      {/* After a refused sending the form itself says so. */}
      {props.isSignedOut && form.failure === undefined && (
        <Alert kind="error">{sessionEnded}</Alert>
      )}
      <RadioGroup
        rows
        name="category"
        label={t('report.category')}
        options={enabled.map(({ id, name, examples }) => ({
          ...{ value: id, label: name[locale], note: examples[locale] },
        }))}
        value={value.categoryId}
        error={categoryError}
        onChange={(categoryId) => onChange({ categoryId })}
      />
      {props.similar}
      <TextField
        multiline
        rows={6}
        name="description"
        label={t('report.description')}
        hint={`${t('report.descriptionHint')} ${t('report.counter', {
          number: lengthOf(value.description),
        })}`}
        error={reasons.description && t('report.error.description')}
        value={value.description}
        onChange={(description) => onChange({ description })}
      />
      <FilesField
        cards
        files={files}
        limits={limits}
        error={filesError}
        onAdd={props.onAddFiles}
        onRemove={props.onRemoveFile}
        onRetry={props.onRetryFile}
      />
      <EarlierFiles
        cards
        value={props.earlier}
        cityId={cityId}
        timeZone={timeZone}
        room={{
          PHOTO: limits.maxPhotos - count('PHOTO'),
          VIDEO: limits.maxVideos - count('VIDEO'),
        }}
        onAdd={props.onAddEarlier}
        onRemove={props.onRemoveEarlier}
      />
      <Actions>
        <Button type="submit" pending={pending}>
          {t(pending ? 'report.sending' : 'report.send')}
        </Button>
      </Actions>
    </Form>
  );
}

export interface DiscardDialogProps {
  readonly onKeep: () => void;
  readonly onDiscard: () => void;
}

/** Leaving a form with something in it (CMP-04). Escape keeps what was typed. */
export function DiscardDialog({ onKeep, onDiscard }: DiscardDialogProps) {
  const { t } = useTranslation();
  return (
    <Dialog title={t('report.discardTitle')} warning={t('report.discardText')} onClose={onKeep}>
      <Actions>
        <Button firstFocus onClick={onKeep}>
          {t('report.keep')}
        </Button>
        <Button variant="danger" onClick={onDiscard}>
          {t('report.discard')}
        </Button>
      </Actions>
    </Dialog>
  );
}
