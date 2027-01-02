import type { LocalizedText, MapReport } from '@msrp/contracts';
import { toLocale, useTranslation } from '@msrp/i18n';
import { DataList, Details, Stack } from '@msrp/ui';
import { formatDay } from '@msrp/ui/dates';
import { useId, useRef } from 'react';
import styles from '../panel.module.css';

type District = MapReport['districts'][number];

const FIGURES = [
  ...(['now', 'added', 'changed', 'hidden', 'returned', 'after', 'keptAsEdited'] as const),
];
const QUALITY = [
  ...(['buildingsWithoutAddress', 'objectsOutsideDistricts', 'overlappingBuildings'] as const),
  ...(['overlappingDistricts', 'distantLabels'] as const),
];
const inBoth = ({ uk, en }: LocalizedText) => `${uk} / ${en}`;

export interface MapReportViewProps {
  readonly report: MapReport;
  /** Of the city. */
  readonly timeZone: string;
}

/** What publishing would change. */
export function MapReportView({ report, timeZone }: MapReportViewProps) {
  const { t, i18n } = useTranslation();
  const locale = toLocale(i18n.language);
  const number = (value: number) => new Intl.NumberFormat(locale).format(value);
  const keptCount = useId();
  const objects = useRef<HTMLDivElement>(null);
  const districts = useRef<HTMLDivElement>(null);
  const figures = FIGURES.map((name) => t(`admin.mapUpdate.objects.${name}`));
  const types = report.objects.map(({ type }) => type);
  /** A changed name differs perhaps in one language only. */
  const nameOf = ({ name, marks }: District) =>
    marks.includes('RENAMED') ? inBoth(name) : name[locale];
  const marksOf = ({ marks, oldName }: District) =>
    marks.length === 0 ? (
      t('admin.mapUpdate.marks.none')
    ) : (
      // The role by name: Safari takes it away from a list without markers.
      <ul role="list" className={styles.names}>
        {marks.map((mark) => (
          <li key={mark}>
            {t(`admin.mapUpdate.marks.${mark}`, { name: oldName && inBoth(oldName) })}
          </li>
        ))}
      </ul>
    );
  const countsOf = ({ objects: counted }: District) =>
    types.map((type) => {
      const { now, hidden } = counted.find((it) => it.type === type) ?? { now: 0, hidden: 0 };
      return t('admin.mapUpdate.districtCell', { now: number(now), hidden: number(hidden) });
    });
  const edited = report.districts.flatMap(({ name, edited: found }) => {
    if (!found) return [];
    const say = (fact: 'same' | 'gone' | 'otherName' | 'otherBoundary', other?: LocalizedText) =>
      t(`admin.mapUpdate.edited.${fact}`, {
        ...{ district: name[locale], name: other && inBoth(other) },
      });
    if (found.isGone) return [say('gone')];
    const differences = [
      ...(found.otherName ? [say('otherName', found.otherName)] : []),
      ...(found.otherBoundary ? [say('otherBoundary')] : []),
    ];
    return differences.length > 0 ? differences : [say('same')];
  });
  const typeNames = types.map((type) => t(`admin.mapUpdate.types.${type}`));
  return (
    <Stack>
      {report.sourceName !== undefined && (
        <p>
          {report.sourceName
            ? t('admin.mapUpdate.first.sourceName', { name: report.sourceName[locale] })
            : t('admin.mapUpdate.first.sourceNoName')}
        </p>
      )}
      <p>
        {report.dataDate
          ? t('admin.mapUpdate.dataDate', { date: formatDay(report.dataDate, timeZone, locale) })
          : t('admin.mapUpdate.dataDateUnknown')}
      </p>
      <h2>{t('admin.mapUpdate.objects.title')}</h2>
      <DataList
        place={objects}
        label={t('admin.mapUpdate.objects.title')}
        columns={[t('admin.mapUpdate.objects.type'), ...figures]}
        widths={['20%', ...figures.map(() => undefined)]}
        items={report.objects.map((it) => ({ ...it, id: it.type }))}
        cells={(it) => [
          t(`admin.mapUpdate.types.${it.type}`),
          ...FIGURES.map((name) => number(it[name])),
        ]}
        card={(it) => (
          <div className={styles.entry}>
            <h3>{t(`admin.mapUpdate.types.${it.type}`)}</h3>
            <Details
              items={FIGURES.map((name, index) => ({
                ...{ term: figures[index]!, value: number(it[name]) },
              }))}
            />
          </div>
        )}
      />
      <p>{t('admin.mapUpdate.moved', { count: report.movedObjects })}</p>
      <h2>{t('admin.mapUpdate.districts.title')}</h2>
      <DataList
        place={districts}
        label={t('admin.mapUpdate.districts.title')}
        columns={[
          ...[t('admin.mapUpdate.districts.district'), t('admin.mapUpdate.districts.changes')],
          ...typeNames,
        ]}
        widths={['24%', '28%', ...types.map(() => undefined)]}
        // Two districts can have one name.
        items={report.districts.map((it, index) => ({ ...it, id: String(index) }))}
        cells={(it) => [nameOf(it), marksOf(it), ...countsOf(it)]}
        card={(it) => (
          <div className={styles.entry}>
            <h3>{nameOf(it)}</h3>
            <Details
              items={[
                { term: t('admin.mapUpdate.districts.changes'), value: marksOf(it) },
                ...countsOf(it).map((value, index) => ({ term: typeNames[index]!, value })),
              ]}
            />
          </div>
        )}
      />
      <p id={keptCount}>
        {t('admin.mapUpdate.editedDistricts', { count: report.editedDistricts })}
      </p>
      {edited.length > 0 && (
        <ul role="list" aria-labelledby={keptCount} className={styles.names}>
          {/* Two districts can have one name. */}
          {edited.map((text, index) => (
            <li key={index}>{text}</li>
          ))}
        </ul>
      )}
      <h2>{t('admin.mapUpdate.quality.title')}</h2>
      <Details
        items={QUALITY.map((name) => ({
          ...{ term: t(`admin.mapUpdate.quality.${name}`), value: number(report.quality[name]) },
        }))}
      />
    </Stack>
  );
}
