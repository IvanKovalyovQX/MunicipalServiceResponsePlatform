import type { AddCategory, AdminCategory, LocalizedText } from '@msrp/contracts';
import { toLocale, useTranslation, type TFunction } from '@msrp/i18n';
import { Button, focusHeading, NoticePlace, StateMessage } from '@msrp/ui';
import { Loaded, problemText, toLoadable } from '@msrp/ui/app';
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
import { isLastEnabled } from './last-enabled.ts';
import { PanelPage } from './panel-page.tsx';
import { CategoryForm } from './screens/category-form.tsx';
import { ConfirmDialog } from './screens/confirm-dialog.tsx';
import { EntryList, STATE_WIDTH, StateBadge, type EntryAction } from './screens/entry-list.tsx';
import { ADMIN } from './session.ts';
import { useFocusBack } from './use-focus-back.ts';

/** What the page needs from the server. Stories give their own. */
export type CategoriesApi = Pick<
  AdminApi,
  'listCategories' | 'listDepartments' | 'addCategory' | 'changeCategory' | 'deleteCategory'
>;

type Done = 'added' | 'saved' | 'wasDisabled' | 'wasEnabled' | 'deleted';
type Outcome =
  | { readonly text: Done; readonly name: LocalizedText }
  | { readonly text: 'changed' | 'gone' }
  | { readonly failure: unknown };

/** The category as it was when the dialog opened: its version is what the admin has seen. */
type Open =
  | { readonly action: 'add' }
  | { readonly action: Exclude<EntryAction, 'enable'>; readonly category: AdminCategory };

export interface CategoriesPageProps extends CityPageProps {
  readonly api: CategoriesApi;
}

/** ADM-06, ADM-07. */
export const CategoriesPage = ({ api, ...page }: CategoriesPageProps) => (
  <CityPage {...page} help="categories">
    {(city) => <CityCategories {...city} person={page.person} api={api} />}
  </CityPage>
);

const contentOf = ({ version, name, examples, departmentId, enabled }: AdminCategory) => ({
  ...{ version, name, examples, departmentId, enabled },
});

/** Why a category was not deleted (4.4). Everything else has the general text. */
function deletionRefusal(t: TFunction, failure: unknown): string | undefined {
  if (!(failure instanceof ApiError)) return undefined;
  if (failure.code === 'SERVICE_UNAVAILABLE') return t('admin.notChecked');
  const has = (name: string) => failure.errors.some(({ field }) => field === name);
  if (has('disabledAt')) return t('admin.tooSoon');
  return has('complaints') ? t('admin.hasComplaints') : undefined;
}

type CityCategoriesProps = ShownCity & Pick<CategoriesPageProps, 'person' | 'api'>;

function CityCategories({ person, cityId, cityName, isNotOpen, api }: CityCategoriesProps) {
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
  // The list names the main department of every category, so it needs both answers.
  const list = toLoadable({
    data: departments.data && categories.data,
    error: categories.error ?? departments.error,
    refetch: () => Promise.all([categories.refetch(), departments.refetch()]),
  });
  const [dialog, setDialog] = useState<Open>();
  const [enabling, setEnabling] = useState<string>();
  const [last, setLast] = useState<{ readonly id: number; readonly outcome: Outcome }>();

  useFocusBack(
    dialog && {
      id: dialog.action === 'add' ? undefined : dialog.category.id,
      label: t(`admin.${dialog.action}`),
    },
  );

  useEffect(() => {
    // The button that was used may be gone together with its category or its state. The new list
    // can be shown a moment after the message, so this is checked after both.
    if (last === undefined || (document.activeElement ?? document.body) !== document.body) return;
    const heading = document.querySelector<HTMLElement>('main h1');
    if (!heading) return;
    heading.tabIndex = -1;
    focusHeading(heading);
  }, [last]);

  /** Rejects when the dialog can show what is wrong. Otherwise it closes over the new list. */
  const run = async (action: () => Promise<unknown>, done: Done, name: LocalizedText) => {
    let outcome: Outcome = { text: done, name };
    try {
      await action();
    } catch (error) {
      if (error instanceof ApiError && error.code === 'VERSION_CONFLICT') {
        outcome = { text: 'changed' };
      } else if (hasStatus(error, 404)) outcome = { text: 'gone' };
      else throw error;
    }
    await client.invalidateQueries({ queryKey: categoriesKey });
    setDialog(undefined);
    setLast((before) => ({ id: (before?.id ?? 0) + 1, outcome }));
  };

  const change = (category: AdminCategory, over: Partial<AdminCategory>, done: Done) =>
    run(
      () => api.changeCategory(category.id, { ...contentOf(category), ...over }),
      done,
      over.name ?? category.name,
    );

  const enable = async (category: AdminCategory) => {
    setEnabling(category.id);
    try {
      await change(category, { enabled: true }, 'wasEnabled');
    } catch (failure) {
      setLast((before) => ({ id: (before?.id ?? 0) + 1, outcome: { failure } }));
    } finally {
      setEnabling(undefined);
    }
  };

  const open = (next: Open) => {
    setDialog(next);
    // Departments may have changed, and a session that has ended is noticed before the typing.
    if (next.action === 'add' || next.action === 'edit') {
      void client.invalidateQueries({ queryKey: departmentsKey });
    }
  };

  const save = (content: AddCategory) => {
    if (dialog?.action === 'edit') return change(dialog.category, content, 'saved');
    return run(() => api.addCategory(cityId, content), 'added', content.name);
  };

  const outcomeText = (outcome: Outcome) => {
    if ('failure' in outcome) return problemText(t, outcome.failure);
    if (!('name' in outcome)) return t(`admin.${outcome.text}`);
    return t(`admin.${outcome.text}`, { name: outcome.name[locale].trim() });
  };
  const nameOf = ({ name }: AdminCategory) => name[locale];
  const isDone = last !== undefined && 'name' in last.outcome;

  if (hasStatus(categories.error, 404)) {
    return <CityNotReady isRefused person={person} cityName={cityName} />;
  }
  return (
    <PanelPage title={t('admin.title', { city: cityName })} person={person} help="categories">
      <CityLinks cityId={cityId} cityName={cityName} isNotOpen={isNotOpen} />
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
              <Button onClick={() => open({ action: 'add' })}>{t('admin.add')}</Button>
            </div>
            {shown.length === 0 ? (
              <StateMessage kind="empty" text={t('admin.noCategories')} />
            ) : (
              <EntryList
                label={t('admin.departments.categoriesLink')}
                nameLabel={t('table.category')}
                facts={[
                  { label: t('admin.examples'), of: ({ examples }) => examples[locale] },
                  {
                    label: t('admin.department'),
                    of: ({ departmentId }) =>
                      departments.data?.find(({ id }) => id === departmentId)?.name[locale],
                  },
                  {
                    label: t('admin.status'),
                    width: STATE_WIDTH,
                    of: ({ enabled }) => <StateBadge enabled={enabled} />,
                  },
                ]}
                items={shown}
                actions={({ enabled }): EntryAction[] =>
                  enabled ? ['edit', 'disable'] : ['edit', 'enable', 'delete']
                }
                enabling={enabling}
                onAction={(action, category) => {
                  if (action === 'enable') void enable(category);
                  else open({ action, category });
                }}
              />
            )}
            {dialog && (dialog.action === 'add' || dialog.action === 'edit') && (
              <CategoryForm
                category={dialog.action === 'edit' ? dialog.category : undefined}
                departments={toLoadable(departments)}
                onClose={() => setDialog(undefined)}
                onSave={save}
              />
            )}
            {dialog?.action === 'disable' && (
              <ConfirmDialog
                title={t('admin.disableTitle')}
                text={t('admin.disableText', { name: nameOf(dialog.category) })}
                note={isLastEnabled(shown, dialog.category.id) ? t('admin.lastEnabled') : undefined}
                confirm={t('admin.disable')}
                onClose={() => setDialog(undefined)}
                onConfirm={() => change(dialog.category, { enabled: false }, 'wasDisabled')}
              />
            )}
            {dialog?.action === 'delete' && (
              <ConfirmDialog
                title={t('admin.deleteTitle')}
                text={t('admin.deleteText', { name: nameOf(dialog.category) })}
                confirm={t('admin.delete')}
                failureText={(failure) => deletionRefusal(t, failure)}
                onClose={() => setDialog(undefined)}
                onConfirm={() => {
                  const { id, version, name } = dialog.category;
                  return run(() => api.deleteCategory(id, version), 'deleted', name);
                }}
              />
            )}
          </>
        )}
      </Loaded>
    </PanelPage>
  );
}
