import type { BoundaryDraft, BoundaryProblem, LocalizedText, Outline } from '@msrp/contracts';
import { toLocale, useTranslation } from '@msrp/i18n';
import { Button, Stack } from '@msrp/ui';
import type { ReactNode, Ref } from 'react';
import { checkedOf } from '../boundary.ts';
import styles from '../boundary.module.css';

/** A place to show on the map, and what it is called, in both languages. */
export interface WantedPlace {
  readonly outlines: readonly Outline[];
  readonly highlighted: boolean;
  readonly kind?: BoundaryProblem['kind'];
  readonly names: readonly LocalizedText[];
}
/** In the language of the page, also when that has changed since the place was shown. */
export function useNameOf() {
  const { t, i18n } = useTranslation();
  const locale = toLocale(i18n.language);
  return ({ kind, names }: WantedPlace) =>
    [
      ...(kind ? [t(`admin.boundary.problems.${kind === 'OVERLAP' ? 'overlap' : 'gap'}`)] : []),
      ...names.map((name) => name[locale]),
    ].join(', ');
}
interface ListProps {
  readonly data: BoundaryDraft;
  /** Absent when there is no map to show it on. */
  readonly onShow?: ((place: WantedPlace) => void) | undefined;
}

interface EntryProps extends Pick<ListProps, 'onShow'> {
  readonly place: WantedPlace;
  /** Tells entries with the same name apart, for screen readers. */
  readonly more?: string;
  readonly children: ReactNode;
}
function Entry({ place, more, onShow, children }: EntryProps) {
  const { t } = useTranslation();
  const nameOf = useNameOf();
  const show = t('admin.boundary.show');
  return (
    <li className={styles.entry}>
      <div className={styles.facts}>{children}</div>
      {onShow && (
        <Button
          variant="secondary"
          fullName={`${show}: ${nameOf(place)}${more ? `, ${more}` : ''}`}
          onClick={() => onShow(place)}
        >
          {show}
        </Button>
      )}
    </li>
  );
}

/** ADM-02: every shown district, and those of an old draft that are shown no more. */
export function BoundaryDistricts({ data, onShow }: ListProps) {
  const { t, i18n } = useTranslation();
  const locale = toLocale(i18n.language);
  const drafted = new Map(data.draft?.districts.map((it) => [it.districtId, it]));
  const shown = new Set(data.districts.map(({ districtId }) => districtId));
  const byName = (a: { name: LocalizedText }, b: { name: LocalizedText }) =>
    a.name[locale].localeCompare(b.name[locale], locale);
  const removed = [...drafted.values()].filter(({ districtId }) => !shown.has(districtId));
  return (
    <section>
      <Stack>
        <h2>{t('admin.boundary.districts')}</h2>
        {/* The role by name: Safari takes it away from a list without markers. */}
        <ul role="list" className={styles.list}>
          {[...data.districts.toSorted(byName), ...removed.toSorted(byName)].map((it) => {
            const { districtId, name, outline } = it;
            const own = drafted.get(districtId);
            const outlines = own && own !== it ? [outline, own.outline] : [outline];
            const isRemoved = !shown.has(districtId);
            return (
              <Entry
                key={districtId}
                place={{ outlines, highlighted: false, names: [name] }}
                onShow={onShow}
              >
                <p className={styles.name}>{name[locale]}</p>
                {own && <p>{t('admin.boundary.inDraft')}</p>}
                {isRemoved && <p>{t('admin.boundary.removed')}</p>}
              </Entry>
            );
          })}
        </ul>
      </Stack>
    </section>
  );
}

interface ProblemsProps extends ListProps {
  readonly heading: Ref<HTMLHeadingElement>;
  readonly checking: boolean;
  readonly onCheck: () => void;
}

/** ADM-03: places in two districts or in none. Never "none" when nobody has looked. */
export function BoundaryProblems({ data, onShow, heading, checking, onCheck }: ProblemsProps) {
  const { t, i18n } = useTranslation();
  const locale = toLocale(i18n.language);
  const checked = checkedOf(data);
  const names = new Map(
    [...(data.draft?.districts ?? []), ...data.districts].map((it) => [it.districtId, it.name]),
  );
  const items = data.problems?.items ?? [];
  const number = (value: number) => new Intl.NumberFormat(locale).format(value);
  const hasLooked = checked.kind === 'none' || checked.kind === 'some';
  return (
    <section>
      <Stack>
        <h2 ref={heading} tabIndex={-1}>
          {t('admin.boundary.problems.title')}
        </h2>
        {hasLooked && (
          <p>{t(`admin.boundary.problems.${data.state === 'NONE' ? 'ofPublished' : 'ofDraft'}`)}</p>
        )}
        {checked.kind === 'out-of-date' && <p>{t('admin.boundary.problems.uncheckedOld')}</p>}
        {checked.kind === 'none' && <p>{t('admin.boundary.problems.none')}</p>}
        {checked.kind === 'not-checked' && (
          <>
            <p>{t('admin.boundary.problems.unchecked')}</p>
            <div>
              <Button variant="secondary" pending={checking} onClick={onCheck}>
                {t('admin.boundary.problems.again')}
              </Button>
            </div>
          </>
        )}
        {checked.kind === 'some' && checked.isCut && (
          <p>
            {t('admin.boundary.problems.largest', {
              ...{ shown: number(items.length), total: number(data.problems?.total ?? 0) },
            })}
          </p>
        )}
        {checked.kind === 'some' && (
          <ul role="list" className={styles.list}>
            {items.map(({ kind, districtIds, areaM2, published, outline }, index) => {
              const title = t(`admin.boundary.problems.${kind === 'OVERLAP' ? 'overlap' : 'gap'}`);
              const around = districtIds.flatMap((id) => names.get(id) ?? []);
              const area = t('admin.boundary.problems.area', { area: number(areaM2) });
              return (
                <Entry
                  // Two places can have the same kind, districts and area.
                  key={index}
                  place={{
                    ...{ outlines: [outline], highlighted: true },
                    ...{ kind, names: around },
                  }}
                  more={area}
                  onShow={onShow}
                >
                  <p className={styles.name}>{title}</p>
                  {around.length > 0 && <p>{around.map((name) => name[locale]).join(', ')}</p>}
                  <p>{area}</p>
                  {published && <p>{t('admin.boundary.problems.published')}</p>}
                </Entry>
              );
            })}
          </ul>
        )}
      </Stack>
    </section>
  );
}
