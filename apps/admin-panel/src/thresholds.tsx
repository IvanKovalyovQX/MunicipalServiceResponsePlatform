import type { AdminDepartment, AdminUnit } from '@msrp/contracts';
import { toLocale, useTranslation } from '@msrp/i18n';
import { NoticePlace, StateMessage } from '@msrp/ui';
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
import { ThresholdBlock } from './screens/threshold-block.tsx';
import { ThresholdDialog } from './screens/threshold-dialog.tsx';
import { ADMIN } from './session.ts';

/** What the page needs from the server. Stories give their own. */
export type ThresholdsApi = Pick<AdminApi, 'listUnits' | 'listDepartments' | 'changeThreshold'>;

/** The unit as it was when the dialog opened: this is what the admin has seen. */
interface Place {
  readonly department: AdminDepartment;
  readonly unit: AdminUnit;
}
type Outcome =
  { readonly text: 'saved'; readonly place: Place } | { readonly text: 'changed' | 'gone' };

export interface ThresholdsPageProps extends CityPageProps {
  readonly api: ThresholdsApi;
}

/** ANL-04: the share of overdue complaints that is accepted in each unit. */
export const ThresholdsPage = ({ api, ...page }: ThresholdsPageProps) => (
  <CityPage {...page} help="overdue-thresholds">
    {(city) => <CityThresholds {...city} person={page.person} api={api} />}
  </CityPage>
);

function CityThresholds(props: ShownCity & Pick<ThresholdsPageProps, 'person' | 'api'>) {
  const { person, cityId, cityName, isNotOpen, api } = props;
  const { t, i18n } = useTranslation();
  const locale = toLocale(i18n.language);
  const client = useQueryClient();
  const units = useQuery({
    queryKey: [ADMIN, 'units', cityId],
    queryFn: ({ signal }) => api.listUnits(cityId, signal),
  });
  const departments = useQuery({
    queryKey: [ADMIN, 'departments', cityId],
    queryFn: ({ signal }) => api.listDepartments(cityId, signal),
  });
  const error = units.error ?? departments.error;
  // An old list is not shown after a failed reading: it would contradict the last message.
  const list = toLoadable({
    data:
      !error && units.data && departments.data
        ? { units: units.data, departments: departments.data }
        : undefined,
    error,
    refetch: () => Promise.all([units.refetch(), departments.refetch()]),
  });
  const [open, setOpen] = useState<Place>();
  const [last, setLast] = useState<{ readonly id: number; readonly outcome: Outcome }>();
  const lastId = last?.id;
  useEffect(() => {
    // After the dialog has given the focus back to its button.
    if (lastId !== undefined) goToHeading();
  }, [lastId]);

  const readAgain = () =>
    Promise.all(
      ['units', 'departments'].map((name) =>
        client.invalidateQueries({ queryKey: [ADMIN, name, cityId] }),
      ),
    );

  /** Rejects when the dialog can show what is wrong. Otherwise it closes over the new list. */
  const save = async (place: Place, percent: number) => {
    const { id, overdueThresholdPercent: seenPercent } = place.unit;
    let outcome: Outcome = { text: 'saved', place };
    try {
      await api.changeThreshold(id, { seenPercent, percent });
    } catch (failure) {
      if (failure instanceof ApiError && failure.code === 'VERSION_CONFLICT') {
        outcome = { text: 'changed' };
      } else if (hasStatus(failure, 404)) outcome = { text: 'gone' };
      else throw failure;
    }
    await readAgain();
    setOpen(undefined);
    setLast((before) => ({ id: (before?.id ?? 0) + 1, outcome }));
  };

  const namesOf = ({ department, unit }: Place) => ({
    ...{ department: department.name[locale], district: unit.districtName[locale] },
  });
  const outcomeText = (outcome: Outcome) =>
    outcome.text === 'saved'
      ? t('admin.thresholds.saved', namesOf(outcome.place))
      : t(`admin.thresholds.${outcome.text}`);

  if (hasStatus(error, 404)) {
    return <CityNotReady isRefused person={person} cityName={cityName} />;
  }
  return (
    <PanelPage
      title={t('admin.thresholds.title', { city: cityName })}
      person={person}
      help="overdue-thresholds"
    >
      <CityLinks cityId={cityId} cityName={cityName} isNotOpen={isNotOpen} />
      <NoticePlace
        notice={
          last && {
            ...{ id: last.id, kind: last.outcome.text === 'saved' ? 'success' : 'error' },
            children: outcomeText(last.outcome),
          }
        }
      />
      <p className={styles.line}>{t('admin.thresholds.note')}</p>
      <Loaded value={list}>
        {(shown) =>
          shown.departments.length === 0 ? (
            <StateMessage kind="empty" text={t('admin.departments.none')} />
          ) : (
            <ul className={styles.cards}>
              {shown.departments.map((department) => (
                <li key={department.id}>
                  <ThresholdBlock
                    department={department}
                    units={shown.units.filter((it) => it.departmentId === department.id)}
                    onChange={(unit) => {
                      setOpen({ department, unit });
                      // A session that has ended, or a deleted department, is noticed at once.
                      void readAgain();
                    }}
                  />
                </li>
              ))}
            </ul>
          )
        }
      </Loaded>
      {open && (
        <ThresholdDialog
          {...namesOf(open)}
          seenPercent={open.unit.overdueThresholdPercent}
          onClose={() => setOpen(undefined)}
          onSave={(percent) => save(open, percent)}
        />
      )}
    </PanelPage>
  );
}
