import type { AdminCategoryRouting, AdminRoutingRule } from '@msrp/contracts';
import { toLocale, useTranslation } from '@msrp/i18n';
import { Checkbox, NoticePlace, StateMessage } from '@msrp/ui';
import { Loaded, toLoadable } from '@msrp/ui/app';
import { ApiError } from '@msrp/ui/http';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import type { AdminApi } from './api.ts';
import {
  CityLinks,
  CityNotReady,
  CityPage,
  hasStatus,
  type CityPageProps,
  type ShownCity,
} from './city-page.tsx';
import { goToHeading } from './go-to-heading.ts';
import { PanelPage } from './panel-page.tsx';
import styles from './panel.module.css';
import { choicesIn, countMissing, isMissing, onlyMissing } from './route-state.ts';
import { isUnitRefused, RouteDialog } from './screens/route-dialog.tsx';
import { RoutingBlock } from './screens/routing-block.tsx';
import { ADMIN } from './session.ts';

/** What the page needs from the server. Stories give their own. */
export type RoutingApi = Pick<
  AdminApi,
  'listRouting' | 'listUnits' | 'listDepartments' | 'changeRoute'
>;

/** The route as it was when the dialog opened: this is what the admin has seen. */
interface Place {
  readonly category: AdminCategoryRouting;
  readonly rule: AdminRoutingRule;
}
type Outcome =
  | { readonly text: 'saved' | 'savedMissing' | 'removed'; readonly place: Place }
  | { readonly text: 'changed' | 'gone' };

export interface RoutingPageProps extends CityPageProps {
  readonly api: RoutingApi;
}

/** ADM-06: which unit gets the complaints of a category in a district. */
export const RoutingPage = ({ api, ...page }: RoutingPageProps) => (
  <CityPage {...page} help="routes">
    {(city) => <CityRouting {...city} person={page.person} api={api} />}
  </CityPage>
);

function CityRouting(props: ShownCity & Pick<RoutingPageProps, 'person' | 'api'>) {
  const { person, cityId, cityName, isNotOpen, api } = props;
  const { t, i18n } = useTranslation();
  const locale = toLocale(i18n.language);
  const client = useQueryClient();
  const keys = ['routing', 'units', 'departments'].map((name) => [ADMIN, name, cityId]);
  const routing = useQuery({
    queryKey: [ADMIN, 'routing', cityId],
    queryFn: ({ signal }) => api.listRouting(cityId, signal),
  });
  const units = useQuery({
    queryKey: [ADMIN, 'units', cityId],
    queryFn: ({ signal }) => api.listUnits(cityId, signal),
  });
  const departments = useQuery({
    queryKey: [ADMIN, 'departments', cityId],
    queryFn: ({ signal }) => api.listDepartments(cityId, signal),
  });
  const error = routing.error ?? units.error ?? departments.error;
  // An old list is not shown after a failed reading: it would contradict the last message.
  const list = toLoadable({
    data:
      !error && routing.data && units.data && departments.data
        ? { categories: routing.data, departments: departments.data }
        : undefined,
    error,
    refetch: () => Promise.all([routing.refetch(), units.refetch(), departments.refetch()]),
  });
  const [isFiltered, setIsFiltered] = useState(false);
  const [open, setOpen] = useState<Place>();
  const [last, setLast] = useState<{ readonly id: number; readonly outcome: Outcome }>();
  const lastId = last?.id;
  useEffect(() => {
    // After the dialog has given the focus back to its button.
    if (lastId !== undefined) goToHeading();
  }, [lastId]);

  const readAgain = () =>
    Promise.all(keys.map((queryKey) => client.invalidateQueries({ queryKey })));

  /** Rejects when the dialog can show what is wrong. Otherwise it closes over the new list. */
  const save = async (place: Place, unitId: string | null) => {
    const { category, rule } = place;
    const seenUnitId = rule.unit?.id ?? null;
    let outcome: Outcome = { text: 'saved', place };
    if (unitId === null && seenUnitId !== null) outcome = { text: 'removed', place };
    if (unitId !== null && isMissing(rule)) outcome = { text: 'savedMissing', place };
    try {
      await api.changeRoute(category.id, rule.district.id, { seenUnitId, unitId });
    } catch (failure) {
      if (failure instanceof ApiError && failure.code === 'VERSION_CONFLICT') {
        outcome = { text: 'changed' };
      } else if (hasStatus(failure, 404)) outcome = { text: 'gone' };
      else {
        if (isUnitRefused(failure)) void readAgain();
        throw failure;
      }
    }
    await readAgain();
    setOpen(undefined);
    setLast((before) => ({ id: (before?.id ?? 0) + 1, outcome }));
  };

  const isDone = last !== undefined && 'place' in last.outcome;
  const outcomeText = (outcome: Outcome) => {
    if (!('place' in outcome)) {
      return t(outcome.text === 'gone' ? 'admin.gone' : 'admin.routes.changed');
    }
    const { category, rule } = outcome.place;
    return t(`admin.routes.${outcome.text}`, {
      ...{ category: category.name[locale], district: rule.district.name[locale] },
    });
  };

  if (hasStatus(error, 404)) {
    return <CityNotReady isRefused person={person} cityName={cityName} />;
  }
  return (
    <PanelPage title={t('admin.routes.title', { city: cityName })} person={person} help="routes">
      <CityLinks cityId={cityId} cityName={cityName} isNotOpen={isNotOpen} />
      <NoticePlace
        notice={
          last && {
            ...{ id: last.id, kind: isDone ? 'success' : 'error' },
            children: outcomeText(last.outcome),
          }
        }
      />
      <p className={styles.line}>{t('admin.routes.effect')}</p>
      <p className={styles.line}>{t('admin.routes.executors')}</p>
      <Loaded value={list}>
        {(shown) => {
          const categories = isFiltered ? onlyMissing(shown.categories) : shown.categories;
          if (shown.categories.length === 0) {
            return <StateMessage kind="empty" text={t('admin.noCategories')} />;
          }
          return (
            <>
              <p className={styles.line}>
                {t('admin.routes.missingCount', { number: countMissing(shown.categories) })}
              </p>
              <Checkbox
                label={t('admin.routes.onlyMissing')}
                name="onlyMissing"
                optional
                checked={isFiltered}
                onChange={setIsFiltered}
              />
              {categories.length === 0 && (
                <StateMessage kind="empty" text={t('admin.routes.noneMissing')} />
              )}
              <ul className={styles.cards}>
                {categories.map((category) => (
                  <li key={category.id}>
                    <RoutingBlock
                      category={category}
                      department={
                        shown.departments.find(({ id }) => id === category.departmentId)?.name[
                          locale
                        ]
                      }
                      onChange={(rule) => {
                        setOpen({ category, rule });
                        // A session that has ended, or a closed department, is noticed at once.
                        void readAgain();
                      }}
                    />
                  </li>
                ))}
              </ul>
            </>
          );
        }}
      </Loaded>
      {open && (
        <RouteDialog
          category={open.category.name[locale]}
          rule={open.rule}
          choices={choicesIn(open.rule.district.id, units.data ?? [], departments.data ?? [])}
          onClose={() => setOpen(undefined)}
          onSave={(unitId) => save(open, unitId)}
        />
      )}
    </PanelPage>
  );
}
