import type { AdminDepartment, LocalizedText } from '@msrp/contracts';
import { toLocale, useTranslation } from '@msrp/i18n';
import { Button, focusHeading, NoticePlace, StateMessage } from '@msrp/ui';
import { Loaded, toLoadable } from '@msrp/ui/app';
import { ApiError } from '@msrp/ui/http';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import type { AdminApi } from './api.ts';
import {
  CityLinks,
  CityPage,
  hasStatus,
  UnknownCity,
  type CityPageProps,
  type ShownCity,
} from './city-page.tsx';
import { PanelPage } from './panel-page.tsx';
import styles from './panel.module.css';
import { DeleteDepartmentDialog, isInUse } from './screens/delete-department-dialog.tsx';
import { DepartmentCard, type DepartmentAction } from './screens/department-card.tsx';
import { DepartmentForm } from './screens/department-form.tsx';
import { ADMIN } from './session.ts';

/** What the page needs from the server. Stories give their own. */
export type DepartmentsApi = Pick<
  AdminApi,
  'listCategories' | 'listDepartments' | 'addDepartment' | 'changeDepartment' | 'deleteDepartment'
>;

const DONE = {
  added: 'admin.departments.added',
  saved: 'admin.saved',
  deleted: 'admin.departments.deleted',
} as const;
type Outcome =
  | { readonly text: keyof typeof DONE; readonly name: LocalizedText }
  | { readonly text: 'changed' | 'gone' };

/** The department as it was when the dialog opened: its version is what the admin has seen. */
type Open =
  | { readonly action: 'add' }
  | { readonly action: DepartmentAction; readonly department: AdminDepartment };

export interface DepartmentsPageProps extends CityPageProps {
  readonly api: DepartmentsApi;
}

/** ADM-06. */
export const DepartmentsPage = ({ api, ...page }: DepartmentsPageProps) => (
  <CityPage {...page}>
    {(city) => <CityDepartments {...city} person={page.person} api={api} />}
  </CityPage>
);

/** To the start of the page, where the message of a finished action stands. */
function goToHeading(): void {
  const heading = document.querySelector<HTMLElement>('main h1');
  if (!heading) return;
  heading.tabIndex = -1;
  focusHeading(heading);
  heading.scrollIntoView({ block: 'nearest' });
}

type CityDepartmentsProps = ShownCity & Pick<DepartmentsPageProps, 'person' | 'api'>;

function CityDepartments({ person, cityId, cityName, api }: CityDepartmentsProps) {
  const { t, i18n } = useTranslation();
  const locale = toLocale(i18n.language);
  const client = useQueryClient();
  const categoriesKey = [ADMIN, 'categories', cityId];
  const departmentsKey = [ADMIN, 'departments', cityId];
  const categories = useQuery({
    queryKey: categoriesKey,
    queryFn: ({ signal }) => api.listCategories(cityId, signal),
  });
  const departments = useQuery({
    queryKey: departmentsKey,
    queryFn: ({ signal }) => api.listDepartments(cityId, signal),
  });
  const error = departments.error ?? categories.error;
  // Every card names its categories, so the list needs both answers. An old list is not shown
  // after a failed reading: it would contradict the message of the last action.
  const list = toLoadable({
    data:
      !error && departments.data && categories.data
        ? { departments: departments.data, categories: categories.data }
        : undefined,
    error,
    refetch: () => Promise.all([departments.refetch(), categories.refetch()]),
  });
  const [dialog, setDialog] = useState<Open>();
  const [last, setLast] = useState<{ readonly id: number; readonly outcome: Outcome }>();
  const lastId = last?.id;
  useEffect(() => {
    // After the dialog has given the focus back to its button.
    if (lastId !== undefined) goToHeading();
  }, [lastId]);

  const readAgain = () =>
    Promise.all([
      client.invalidateQueries({ queryKey: departmentsKey }),
      client.invalidateQueries({ queryKey: categoriesKey }),
    ]);

  /** Rejects when the dialog can show what is wrong. Otherwise it closes over the new list. */
  const run = async (action: () => Promise<unknown>, done: Outcome) => {
    let outcome = done;
    try {
      await action();
    } catch (failure) {
      if (failure instanceof ApiError && failure.code === 'VERSION_CONFLICT') {
        outcome = { text: 'changed' };
      } else if (hasStatus(failure, 404)) outcome = { text: 'gone' };
      else {
        if (isInUse(failure)) void readAgain();
        throw failure;
      }
    }
    await readAgain();
    setDialog(undefined);
    setLast((before) => ({ id: (before?.id ?? 0) + 1, outcome }));
  };

  const open = (next: Open) => {
    setDialog(next);
    // A session that has ended is noticed before the typing.
    if (next.action !== 'delete') {
      void client.invalidateQueries({ queryKey: departmentsKey });
    }
  };
  const close = () => setDialog(undefined);

  const save = (name: LocalizedText) => {
    if (dialog?.action !== 'edit') {
      return run(() => api.addDepartment(cityId, { name }), { text: 'added', name });
    }
    const { id, version } = dialog.department;
    return run(() => api.changeDepartment(id, { version, name }), { text: 'saved', name });
  };

  const isDone = last !== undefined && 'name' in last.outcome;
  const outcomeText = (outcome: Outcome) =>
    'name' in outcome
      ? t(DONE[outcome.text], { name: outcome.name[locale].trim() })
      : t(`admin.departments.${outcome.text}`);

  if (hasStatus(error, 404)) return <UnknownCity person={person} />;
  return (
    <PanelPage title={t('admin.departments.title', { city: cityName })} person={person}>
      <CityLinks cityId={cityId} cityName={cityName} />
      <NoticePlace
        notice={
          last && {
            ...{ id: last.id, kind: isDone ? 'success' : 'error' },
            children: outcomeText(last.outcome),
          }
        }
      />
      <Loaded value={list}>
        {(shown) => (
          <>
            <div>
              <Button onClick={() => open({ action: 'add' })}>{t('admin.departments.add')}</Button>
            </div>
            {shown.departments.length === 0 && (
              <StateMessage kind="empty" text={t('admin.departments.none')} />
            )}
            <ul className={styles.cards}>
              {shown.departments.map((department) => (
                <li key={department.id}>
                  <DepartmentCard
                    department={department}
                    categories={shown.categories.filter(
                      ({ departmentId }) => departmentId === department.id,
                    )}
                    onAction={(action) => open({ action, department })}
                  />
                </li>
              ))}
            </ul>
          </>
        )}
      </Loaded>
      {(dialog?.action === 'add' || dialog?.action === 'edit') && (
        <DepartmentForm
          department={dialog.action === 'edit' ? dialog.department : undefined}
          onClose={close}
          onSave={save}
        />
      )}
      {dialog?.action === 'delete' && (
        <DeleteDepartmentDialog
          name={dialog.department.name[locale]}
          onClose={close}
          onConfirm={() => {
            const { id, version, name } = dialog.department;
            return run(() => api.deleteDepartment(id, version), { text: 'deleted', name });
          }}
        />
      )}
    </PanelPage>
  );
}
