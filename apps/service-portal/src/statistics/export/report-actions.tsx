import { toLocale, useTranslation } from '@msrp/i18n';
import { Actions, Alert, Button } from '@msrp/ui';
import { useState } from 'react';
import type { Choice } from '../periods.ts';
import { toCsv } from './csv.ts';
import { download, fileNameOf, type Format } from './download.ts';
import { reportOf, type ReportInput } from './report.ts';
import { toXlsx } from './xlsx.ts';

const WRITERS = { csv: toCsv, xlsx: toXlsx };

interface RefreshProps {
  readonly isRefreshing: boolean;
  readonly onRefresh: () => void;
}
interface ReportActionsProps
  extends RefreshProps, Pick<ReportInput, 'summary' | 'cityName' | 'isRefreshFailed'> {
  /** There are figures, and it is known whether the city has a name. */
  readonly isReady: boolean;
  readonly choice: Choice;
}

/** "Refresh", and the figures on the screen as a file (ANL-06). No request is sent for it. */
export function ReportActions({
  isReady,
  isRefreshing,
  onRefresh,
  choice,
  ...shown
}: ReportActionsProps) {
  const { t, i18n } = useTranslation();
  // Each failure has a number, because repeated news is read out only in a new element. Another
  // choice is read first, so its figures come with a new row and without the failure.
  const [failure, setFailure] = useState<number>();
  const save = (format: Format) => {
    try {
      const locale = toLocale(i18n.language);
      const report = reportOf({ ...shown, choice, locale, t, createdAt: new Date() });
      download(fileNameOf(shown.summary.period.id, format), WRITERS[format](report), format);
      setFailure(undefined);
    } catch {
      setFailure((last = 0) => last + 1);
    }
  };
  return (
    <ActionRow
      isRefreshing={isRefreshing}
      onRefresh={onRefresh}
      {...(isReady && { onSave: save })}
      {...(failure !== undefined && { failure })}
    />
  );
}

export interface ActionRowProps extends RefreshProps {
  /** Absent when there is nothing to save. */
  readonly onSave?: (format: Format) => void;
  /** The number of the failure that is shown. */
  readonly failure?: number;
}

export function ActionRow({ isRefreshing, onRefresh, onSave, failure }: ActionRowProps) {
  const { t } = useTranslation();
  return (
    <>
      {failure !== undefined && (
        <Alert key={failure} kind="error">
          {t('statistics.export.failed')}
        </Alert>
      )}
      <Actions>
        <Button variant="secondary" pending={isRefreshing} onClick={onRefresh}>
          {t('statistics.refresh')}
        </Button>
        {onSave && (
          <>
            <Button variant="secondary" onClick={() => onSave('csv')}>
              {t('statistics.export.downloadCsv')}
            </Button>
            <Button variant="secondary" onClick={() => onSave('xlsx')}>
              {t('statistics.export.downloadXlsx')}
            </Button>
          </>
        )}
      </Actions>
    </>
  );
}
