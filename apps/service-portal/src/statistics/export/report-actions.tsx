import { toLocale, useTranslation } from '@msrp/i18n';
import { Actions, Alert, Announcement, Button } from '@msrp/ui';
import { useEffect, useRef, useState } from 'react';
import type { Choice } from '../periods.ts';
import { toCsv } from './csv.ts';
import { download, fileNameOf, type Format } from './download.ts';
import { documentOf } from './pdf/document.ts';
import { loadFont } from './pdf/load-font.ts';
import { toPdf } from './pdf/write.ts';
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

/**
 * "Refresh", and the figures on the screen as a file (ANL-06). The server is not asked for it. The
 * page gives another choice a new row, so a failure and a file in the making end with their choice.
 */
export function ReportActions({
  isReady,
  isRefreshing,
  onRefresh,
  choice,
  ...shown
}: ReportActionsProps) {
  const { t, i18n } = useTranslation();
  // Each failure has a number, because repeated news is read out only in a new element.
  const failures = useRef(0);
  const [failure, setFailure] = useState<number>();
  const fail = () => {
    failures.current += 1;
    setFailure(failures.current);
  };
  const [isMaking, setIsMaking] = useState(false);
  const isShown = useRef(true);
  useEffect(() => {
    isShown.current = true;
    return () => {
      isShown.current = false;
    };
  }, []);
  const contentNow = () => {
    const locale = toLocale(i18n.language);
    return { ...shown, choice, locale, t, createdAt: new Date() };
  };
  const nameIn = (format: Format) => fileNameOf(shown.summary.period.id, format);
  const save = (format: keyof typeof WRITERS) => {
    try {
      download(nameIn(format), WRITERS[format](reportOf(contentNow())), format);
      setFailure(undefined);
    } catch {
      fail();
    }
  };
  // The font is read first, but the file has what the page shows at the press.
  const savePdf = async () => {
    setFailure(undefined);
    setIsMaking(true);
    try {
      const [name, content] = [nameIn('pdf'), documentOf(contentNow())];
      const font = await loadFont();
      if (isShown.current) download(name, toPdf(content, font), 'pdf');
    } catch {
      if (isShown.current) fail();
    }
    setIsMaking(false);
  };
  return (
    <ActionRow
      isRefreshing={isRefreshing}
      onRefresh={onRefresh}
      isMaking={isMaking}
      {...(isReady && {
        onSave: (format: Format) => (format === 'pdf' ? void savePdf() : save(format)),
      })}
      {...(failure !== undefined && { failure })}
    />
  );
}

export interface ActionRowProps extends RefreshProps {
  /** Absent when there is nothing to save. */
  readonly onSave?: (format: Format) => void;
  /** A PDF file is being made. */
  readonly isMaking: boolean;
  /** The number of the failure that is shown. */
  readonly failure?: number;
}

export function ActionRow({ isRefreshing, onRefresh, onSave, isMaking, failure }: ActionRowProps) {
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
            <Button variant="secondary" pending={isMaking} onClick={() => onSave('pdf')}>
              {t('statistics.export.downloadPdf')}
            </Button>
          </>
        )}
      </Actions>
      <Announcement>{isMaking && t('statistics.export.preparingPdf')}</Announcement>
    </>
  );
}
