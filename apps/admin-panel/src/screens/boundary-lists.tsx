import type {
  BoundaryDraft,
  BoundaryProblem,
  LocalizedText,
  Outline,
  OutlinedDistrict,
  PublishedDistrict,
} from '@msrp/contracts';
import { toLocale, useTranslation } from '@msrp/i18n';
import { Button, Stack } from '@msrp/ui';
import { useState, type ReactNode, type Ref } from 'react';
import type { FollowEntry } from '../boundary-follow.ts';
import { checkedOf } from '../boundary.ts';
import styles from '../boundary.module.css';
import { FollowButton, FollowText } from './boundary-following.tsx';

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
  /** Another button, before the one that shows it. */
  readonly action?: ReactNode;
  readonly children: ReactNode;
}
export function Entry({ place, more, action, onShow, children }: EntryProps) {
  const { t } = useTranslation();
  const nameOf = useNameOf();
  const show = t('admin.boundary.show');
  return (
    <li className={styles.entry}>
      <div className={styles.facts}>{children}</div>
      {action}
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

export interface DistrictsProps extends ListProps {
  readonly draft: readonly OutlinedDistrict[];
  readonly followOf: (district: PublishedDistrict) => FollowEntry | undefined;
  readonly onFollow: (district: PublishedDistrict) => void;
}

/** ADM-02: every shown district, and those of an old draft that are shown no more. */
export function BoundaryDistricts({ data, draft, followOf, onFollow, onShow }: DistrictsProps) {
  const { t, i18n } = useTranslation();
  const locale = toLocale(i18n.language);
  const drafted = new Map(draft.map((it) => [it.districtId, it]));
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
            const follow = isRemoved ? undefined : followOf(it);
            return (
              <Entry
                key={districtId}
                place={{ outlines, highlighted: false, names: [name] }}
                action={
                  follow && (
                    <FollowButton
                      {...{ districtId, name: name[locale], action: follow.action }}
                      onPress={() => onFollow(it)}
                    />
                  )
                }
                onShow={onShow}
              >
                <p className={styles.name}>{name[locale]}</p>
                {own && <p>{t('admin.boundary.inDraft')}</p>}
                {isRemoved && <p>{t('admin.boundary.removed')}</p>}
                {follow && <FollowText {...follow} />}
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
  readonly isUnsaved: boolean;
  readonly checking: boolean;
  readonly onCheck: () => void;
}

/** ADM-03: places in two districts or in none. Never "none" when nobody has looked. */
export function BoundaryProblems(props: ProblemsProps) {
  const { data, onShow, heading, isUnsaved, checking, onCheck } = props;
  const { t, i18n } = useTranslation();
  const locale = toLocale(i18n.language);
  const checked = checkedOf(data);
  const names = new Map(
    [...(data.draft?.districts ?? []), ...data.districts].map((it) => [it.districtId, it.name]),
  );
  const items = data.problems?.items ?? [];
  // An answer that says the same is not a new object, so the checks themselves are counted.
  const [{ wasChecking, answers }, setAnswers] = useState({ wasChecking: checking, answers: 0 });
  if (wasChecking !== checking) {
    setAnswers({ wasChecking: checking, answers: checking ? answers : answers + 1 });
  }
  const number = (value: number) => new Intl.NumberFormat(locale).format(value);
  const hasLooked = checked.kind === 'none' || checked.kind === 'some';
  return (
    <section>
      <Stack>
        <h2 ref={heading} tabIndex={-1}>
          {t('admin.boundary.problems.title')}
        </h2>
        {isUnsaved && <p>{t('admin.boundary.edit.notIncluded')}</p>}
        {hasLooked && (
          <p>{t(`admin.boundary.problems.${data.state === 'NONE' ? 'ofPublished' : 'ofDraft'}`)}</p>
        )}
        {checked.kind === 'out-of-date' && <p>{t('admin.boundary.problems.uncheckedOld')}</p>}
        {checked.kind === 'none' && <p>{t('admin.boundary.problems.none')}</p>}
        {checked.kind === 'not-checked' && (
          <>
            {/* With every answer, so that one that changes nothing is heard too. */}
            <div role="status">
              <p key={answers}>{t('admin.boundary.problems.unchecked')}</p>
            </div>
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
              // Their buttons need names that differ.
              const same = items.flatMap((it, at) =>
                it.kind === kind &&
                it.areaM2 === areaM2 &&
                it.districtIds.join() === districtIds.join()
                  ? [at]
                  : [],
              );
              const area = t('admin.boundary.problems.area', { area: number(areaM2) });
              return (
                <Entry
                  // Two places can have the same kind, districts and area.
                  key={index}
                  place={{
                    ...{ outlines: [outline], highlighted: true },
                    ...{ kind, names: around },
                  }}
                  more={same.length > 1 ? `${area}, ${same.indexOf(index) + 1}` : area}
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
