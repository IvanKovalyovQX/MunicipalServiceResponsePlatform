import type { BoundaryChanges, BoundaryDraft, LocalizedText } from '@msrp/contracts';
import { toLocale, useTranslation } from '@msrp/i18n';
import { Actions, Alert, Button, Stack } from '@msrp/ui';
import { useRef, type ReactNode } from 'react';
import { obstaclesOf, outlineOfBox, type ShownChanges } from '../boundary-changes.ts';
import styles from '../boundary.module.css';
import { Entry, type WantedPlace } from './boundary-lists.tsx';

export interface BoundaryChangesProps {
  readonly data: BoundaryDraft;
  readonly changes: ShownChanges;
  readonly isUnsaved: boolean;
  /** Absent when there is no map to show it on. */
  readonly onShow: ((place: WantedPlace) => void) | undefined;
}

/** ADM-11: what publishing the saved draft would change. Unknown numbers are never shown as 0. */
export function BoundaryChangesSection(props: BoundaryChangesProps) {
  const { data, changes, isUnsaved, onShow } = props;
  const { now, again } = changes;
  const { t, i18n } = useTranslation();
  const locale = toLocale(i18n.language);
  const number = (value: number) => new Intl.NumberFormat(locale).format(value);
  const heading = useRef<HTMLHeadingElement>(null);
  const answer = now.kind === 'known' ? now.answer : undefined;
  const moved = answer?.moved.total ?? 0;
  return (
    <section>
      <Stack>
        <h2 ref={heading} tabIndex={-1}>
          {t('admin.boundary.changes.title')}
        </h2>
        {isUnsaved && <p>{t('admin.boundary.changes.notIncluded')}</p>}
        <div role="status">
          {now.kind === 'reading' && <p>{t('admin.boundary.changes.loading')}</p>}
          {answer && (
            <p>
              {moved > 0
                ? t('admin.boundary.changes.moved', { count: moved })
                : t('admin.boundary.changes.none')}
            </p>
          )}
        </div>
        {now.kind === 'failed' && <Alert kind="error">{t('admin.boundary.changes.failed')}</Alert>}
        <div>
          <Button
            variant="secondary"
            pending={now.kind === 'reading'}
            unavailable={now.kind === 'waiting'}
            onClick={again}
          >
            {t('admin.boundary.changes.again')}
          </Button>
        </div>
        {answer && (
          <Counted
            {...{ data, answer, number, onShow }}
            onAgain={() => {
              // The button goes away with the numbers.
              heading.current?.focus();
              again();
            }}
          />
        )}
      </Stack>
    </section>
  );
}

interface CountedProps extends Pick<BoundaryChangesProps, 'data' | 'onShow'> {
  readonly answer: BoundaryChanges;
  readonly number: (value: number) => string;
  readonly onAgain: () => void;
}
type Item = BoundaryChanges['outside']['items'][number];
type Group = BoundaryChanges['outside']['groups'][number];

function Counted({ data, answer, number, onShow, onAgain }: CountedProps) {
  const { t, i18n } = useTranslation();
  const locale = toLocale(i18n.language);
  const { moved, outside, emptiedDistrictIds, openComplaints } = answer;
  const { isUnchecked, prevents, isReady } = obstaclesOf(data, answer);
  const names = new Map(data.districts.map(({ districtId, name }) => [districtId, name[locale]]));
  const nameOf = (id: string) => names.get(id) ?? id;
  const pairOf = ({ fromDistrictId, toDistrictId }: { [key in PairKey]: string }) =>
    t('admin.boundary.changes.pair', { from: nameOf(fromDistrictId), to: nameOf(toDistrictId) });
  const fromOf = ({ fromDistrictId }: { fromDistrictId: string }) =>
    t('admin.boundary.changes.outsideFrom', { district: nameOf(fromDistrictId) });
  const byText = <T,>(list: readonly T[], textOf: (it: T) => string) =>
    list.toSorted((a, b) => textOf(a).localeCompare(textOf(b), locale));
  const numbersOf = ({ buildings, streetSegments, areas }: Group) =>
    t('admin.boundary.changes.numbers', {
      ...{ buildings: number(buildings), streets: number(streetSegments), areas: number(areas) },
    });
  const cutOf = ({ total, items }: { total: number; items: readonly unknown[] }) =>
    total > items.length && (
      <p>
        {t('admin.boundary.changes.first', {
          ...{ shown: number(items.length), total: number(total) },
        })}
      </p>
    );
  const same = sameNames([...moved.items, ...outside.items], locale);
  const newTotal = data.problems?.newTotal ?? 0;
  return (
    <>
      {moved.total > 0 && (
        <>
          <ul role="list" className={styles.list}>
            {byText(moved.groups, pairOf).map((it) => (
              <li key={`${it.fromDistrictId} ${it.toDistrictId}`} className={styles.entry}>
                <div className={styles.facts}>
                  <p className={styles.name}>{pairOf(it)}</p>
                  <p>{numbersOf(it)}</p>
                </div>
              </li>
            ))}
          </ul>
          {openComplaints !== undefined && (
            <p>{t('admin.boundary.changes.complaints', { count: openComplaints })}</p>
          )}
        </>
      )}
      {openComplaints === undefined && (
        <>
          <Alert kind="error">{t('admin.boundary.changes.uncounted')}</Alert>
          <Actions>
            <Button variant="secondary" onClick={onAgain}>
              {t('admin.boundary.changes.tryAgain')}
            </Button>
          </Actions>
        </>
      )}
      {cutOf(moved)}
      {moved.items.length > 0 && (
        <ul role="list" className={styles.list}>
          {moved.items.map((it) => (
            <ObjectEntry key={it.objectId} item={it} same={same.get(it.objectId)} onShow={onShow}>
              <p>{pairOf(it)}</p>
              {(it.openComplaints ?? 0) > 0 && (
                <p>
                  {t('admin.boundary.changes.itemComplaints', {
                    count: it.openComplaints!,
                  })}
                </p>
              )}
            </ObjectEntry>
          ))}
        </ul>
      )}
      {prevents && (
        <>
          <h3>{t('admin.boundary.changes.prevents')}</h3>
          {outside.total > 0 && (
            <>
              <p>{t('admin.boundary.changes.outside', { count: outside.total })}</p>
              <ul role="list" className={styles.list}>
                {byText(outside.groups, fromOf).map((it) => (
                  <li key={it.fromDistrictId} className={styles.entry}>
                    <div className={styles.facts}>
                      <p className={styles.name}>{fromOf(it)}</p>
                      <p>{numbersOf(it)}</p>
                    </div>
                  </li>
                ))}
              </ul>
              {cutOf(outside)}
              <ul role="list" className={styles.list}>
                {outside.items.map((it) => (
                  <ObjectEntry
                    key={it.objectId}
                    item={it}
                    same={same.get(it.objectId)}
                    onShow={onShow}
                  >
                    <p>{fromOf(it)}</p>
                  </ObjectEntry>
                ))}
              </ul>
            </>
          )}
          {emptiedDistrictIds.length > 0 && (
            <ul role="list" className={styles.list}>
              {byText(emptiedDistrictIds, nameOf).map((id) => (
                <li key={id} className={styles.entry}>
                  <p>{t('admin.boundary.changes.emptied', { district: nameOf(id) })}</p>
                </li>
              ))}
            </ul>
          )}
          {isUnchecked && <p>{t('admin.boundary.changes.unchecked')}</p>}
        </>
      )}
      {isReady && <p>{t('admin.boundary.changes.ready')}</p>}
      {newTotal > 0 && <p>{t('admin.boundary.changes.newProblems', { count: newTotal })}</p>}
    </>
  );
}
type PairKey = 'fromDistrictId' | 'toDistrictId';

const namesOf = ({ title, detail }: Item): LocalizedText[] => (detail ? [title, detail] : [title]);

/** The place among objects with the same name, for the names of their buttons. */
function sameNames(items: readonly Item[], locale: 'uk' | 'en'): ReadonlyMap<string, number> {
  const all = Map.groupBy(items, (it) =>
    namesOf(it)
      .map((name) => name[locale])
      .join(', '),
  );
  return new Map(
    [...all.values()].flatMap((group) =>
      group.length > 1 ? group.map((it, index): [string, number] => [it.objectId, index + 1]) : [],
    ),
  );
}

interface ObjectEntryProps extends Pick<BoundaryChangesProps, 'onShow'> {
  readonly item: Item;
  readonly same: number | undefined;
  readonly children: ReactNode;
}
function ObjectEntry({ item, same, onShow, children }: ObjectEntryProps) {
  const { i18n } = useTranslation();
  const locale = toLocale(i18n.language);
  const names = namesOf(item);
  return (
    <Entry
      place={{ outlines: [outlineOfBox(item.bbox)], highlighted: true, names }}
      {...(same !== undefined && { more: String(same) })}
      onShow={onShow}
    >
      {names.map((name, index) => (
        <p key={index} className={index === 0 ? styles.name : undefined}>
          {name[locale]}
        </p>
      ))}
      {children}
    </Entry>
  );
}
