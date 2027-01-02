import type { AdminCity, ChangeCity, CreateCity, LocalizedText } from '@msrp/contracts';
import { toLocale, useTranslation } from '@msrp/i18n';
import { Button, LANGUAGE_NAMES, NoticePlace, Stack, StateMessage } from '@msrp/ui';
import { Loaded, problemText, toLoadable } from '@msrp/ui/app';
import { ApiError } from '@msrp/ui/http';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import type { AdminApi } from './api.ts';
import { ALL_CITIES, isPrepared, PUBLIC_CITIES } from './city-lists.ts';
import { hasStatus } from './city-page.tsx';
import type { ReadinessApi } from './city-readiness.ts';
import { goToHeading } from './go-to-heading.ts';
import { isLastEnabled } from './last-enabled.ts';
import { PanelPage, type PersonActions } from './panel-page.tsx';
import { CityAddForm } from './screens/city-add-form.tsx';
import { relationIn } from './screens/city-fields.tsx';
import { CityForm, isBusy } from './screens/city-form.tsx';
import { CityReadinessLines } from './screens/city-readiness-lines.tsx';
import { ConfirmDialog } from './screens/confirm-dialog.tsx';
import { EntryList, STATE_WIDTH, StateBadge } from './screens/entry-list.tsx';
import { useFocusBack } from './use-focus-back.ts';

/** What the page needs from the server. Stories give their own. */
export type CitiesApi = Pick<AdminApi, 'listAdminCities' | 'createCity' | 'changeCity'> &
  ReadinessApi;

const DONE = {
  saved: 'admin.saved',
  added: 'admin.newCity.added',
  opened: 'admin.newCity.opened',
  disabled: 'admin.cityEdit.wasDisabled',
  enabled: 'admin.cityEdit.wasEnabled',
} as const;
const REFUSED = {
  changed: 'admin.cityEdit.changed',
  gone: 'admin.unknownCity',
  noMap: 'admin.newCity.noMapRefused',
} as const;
type Outcome =
  | { readonly text: keyof typeof DONE; readonly name: LocalizedText }
  | { readonly text: keyof typeof REFUSED }
  | { readonly failure: unknown };

/** The city as it was when the dialog opened: its version is what the admin has seen. */
type Open =
  | { readonly action: 'add' }
  | { readonly action: 'edit' | 'disable' | 'open'; readonly city: AdminCity };

const isRefusedFor = (failure: unknown, ...fields: string[]) =>
  failure instanceof ApiError &&
  failure.status === 409 &&
  failure.errors.some(({ field }) => fields.includes(field));

/** A city that was never open is opened in a dialog, and only when it has a map. */
const actionsOf = ({ enabled, awaitsOpening, hasMap }: AdminCity) => {
  if (awaitsOpening) return hasMap ? (['edit', 'open'] as const) : (['edit'] as const);
  return ['edit', enabled ? 'disable' : 'enable'] as const;
};

export interface CitiesPageProps {
  readonly person: PersonActions;
  readonly api: CitiesApi;
}

/** ADM-01: every city, also disabled ones. */
export function CitiesPage({ person, api }: CitiesPageProps) {
  const { t, i18n } = useTranslation();
  const locale = toLocale(i18n.language);
  const client = useQueryClient();
  const { data, error, refetch } = useQuery({
    queryKey: ALL_CITIES,
    queryFn: ({ signal }) => api.listAdminCities(signal),
  });
  // An old list is not shown after a failed reading: it would contradict the last message.
  const list = toLoadable({ data: error ? undefined : data, error, refetch });
  const [dialog, setDialog] = useState<Open>();
  const [enabling, setEnabling] = useState<string>();
  /** How many attempts have ended. The message goes when the next one starts. */
  const [ended, setEnded] = useState(0);
  const [outcome, setOutcome] = useState<Outcome>();
  const openerOf = (opened: Open) => {
    if (opened.action === 'add') return { label: t('admin.newCity.add') };
    const { action, city } = opened;
    const label = t(action === 'open' ? 'admin.newCity.open' : `admin.${action}`);
    return { id: city.id, label };
  };
  useFocusBack(dialog && openerOf(dialog));
  useEffect(() => {
    // The button that was used may be gone together with the state of its city.
    if (ended > 0 && (document.activeElement ?? document.body) === document.body) goToHeading();
  }, [ended]);

  const end = (next: Outcome) => {
    setOutcome(next);
    setEnded((count) => count + 1);
  };
  /** Closes the dialog over the new list. */
  const finish = async (next: Outcome) => {
    // The next page of a city must not begin with what residents saw before.
    client.removeQueries({ queryKey: PUBLIC_CITIES });
    await client.invalidateQueries({ queryKey: ALL_CITIES });
    // Not a dialog that was opened while "Enable" was running.
    setDialog((now) => (now === dialog ? undefined : now));
    end(next);
  };
  const add = async (city: CreateCity) => {
    setOutcome(undefined);
    const added = await api.createCity(city);
    await finish({ text: 'added', name: added.name });
  };
  /** Rejects when the dialog can show what is wrong. */
  const change = async (
    { id, version, name, timezone, enabled, defaultLanguage }: AdminCity,
    over: Partial<Omit<ChangeCity, 'version'>>,
    text: keyof typeof DONE,
  ) => {
    let next: Outcome;
    setOutcome(undefined);
    try {
      const known = { version, name, timezone, enabled, defaultLanguage };
      const saved = await api.changeCity(id, { ...known, ...over });
      next = { text, name: saved.name };
    } catch (failure) {
      if (failure instanceof ApiError && failure.code === 'VERSION_CONFLICT') {
        next = { text: 'changed' };
      } else if (hasStatus(failure, 404)) next = { text: 'gone' };
      else if (isRefusedFor(failure, 'enabled')) next = { text: 'noMap' };
      else {
        // The first map was published meanwhile. The next dialog then shows the source as it is.
        if (isRefusedFor(failure, 'source')) {
          void client.invalidateQueries({ queryKey: ALL_CITIES });
        }
        throw failure;
      }
    }
    await finish(next);
  };
  const enable = async (city: AdminCity) => {
    setEnabling(city.id);
    try {
      await change(city, { enabled: true }, 'enabled');
    } catch (failure) {
      end({ failure });
    } finally {
      setEnabling(undefined);
    }
  };
  const close = () => setDialog(undefined);
  const ownerOf = (boundary: string) =>
    data?.find(({ source }) => source?.relationId === relationIn(boundary))?.name[locale];
  const busyText = (failure: unknown) => (isBusy(failure) ? t('admin.cityEdit.busy') : undefined);
  const outcomeText = (shown: Outcome) => {
    if ('failure' in shown) return busyText(shown.failure) ?? problemText(t, shown.failure);
    if (!('name' in shown)) return t(REFUSED[shown.text]);
    // The city is called `city` in its own texts and `name` in the general one.
    return t(DONE[shown.text], { name: shown.name[locale], city: shown.name[locale] });
  };
  const byName = (a: AdminCity, b: AdminCity) =>
    a.name[locale].localeCompare(b.name[locale], locale);

  return (
    <PanelPage title={t('cities')} person={person}>
      <NoticePlace
        notice={
          outcome && {
            ...{ id: ended, kind: 'name' in outcome ? 'success' : 'error' },
            children: outcomeText(outcome),
          }
        }
      />
      <Loaded value={list}>
        {(cities) => (
          <Stack>
            <div data-actions="">
              <Button onClick={() => setDialog({ action: 'add' })}>{t('admin.newCity.add')}</Button>
            </div>
            {cities.length === 0 ? (
              <StateMessage kind="empty" text={t('admin.noCities')} />
            ) : (
              <EntryList
                label={t('cities')}
                nameLabel={t('admin.cityEdit.city')}
                facts={[
                  {
                    ...{ label: t('admin.status'), width: STATE_WIDTH },
                    of: ({ id, enabled, awaitsOpening, hasMap }) => (
                      <>
                        {awaitsOpening ? (
                          <>
                            <StateBadge enabled={false} text={t('admin.newCity.state')} />
                            {!hasMap && <p>{t('admin.newCity.noMap')}</p>}
                          </>
                        ) : (
                          <StateBadge
                            enabled={enabled}
                            text={t(enabled ? 'admin.cityEdit.enabled' : 'admin.cityEdit.disabled')}
                          />
                        )}
                        {person.unsaved?.some(({ cityId }) => cityId === id) && (
                          <p>{t('admin.boundary.edit.marked')}</p>
                        )}
                      </>
                    ),
                  },
                  {
                    ...{ label: t('admin.cityEdit.timezone'), width: '10rem' },
                    of: ({ timezone }) => timezone,
                  },
                  {
                    ...{ label: t('admin.cityLanguage.label'), width: '8rem' },
                    of: ({ defaultLanguage }) => (
                      <span lang={defaultLanguage}>
                        {LANGUAGE_NAMES.find(({ code }) => code === defaultLanguage)?.name}
                      </span>
                    ),
                  },
                ]}
                items={cities.toSorted(byName)}
                linkOf={(city) =>
                  city.enabled || isPrepared(city) ? `/cities/${city.id}` : undefined
                }
                actions={actionsOf}
                enabling={enabling}
                pages={[
                  {
                    text: t('admin.mapUpdate.link'),
                    to: ({ id }) => `/cities/${id}/map-update`,
                  },
                  {
                    text: t('admin.boundary.link'),
                    to: ({ id, hasMap }) =>
                      hasMap ? `/cities/${id}/district-boundaries` : undefined,
                  },
                ]}
                onAction={(action, city) => {
                  if (action === 'enable') void enable(city);
                  else setDialog({ action, city });
                }}
              />
            )}
          </Stack>
        )}
      </Loaded>
      {dialog?.action === 'add' && <CityAddForm ownerOf={ownerOf} onClose={close} onSave={add} />}
      {dialog?.action === 'open' && (
        <ConfirmDialog
          title={t('admin.newCity.openTitle')}
          text={t('admin.newCity.openText', { city: dialog.city.name[locale] })}
          confirm={t('admin.newCity.openConfirm')}
          failureText={busyText}
          onClose={close}
          onConfirm={() => change(dialog.city, { enabled: true }, 'opened')}
        >
          <CityReadinessLines cityId={dialog.city.id} api={api} />
        </ConfirmDialog>
      )}
      {dialog?.action === 'edit' && (
        <CityForm
          city={dialog.city}
          ownerOf={ownerOf}
          onClose={close}
          onSave={(content) => change(dialog.city, content, 'saved')}
        />
      )}
      {dialog?.action === 'disable' && (
        <ConfirmDialog
          title={t('admin.cityEdit.disableTitle')}
          text={t('admin.cityEdit.disableText', { city: dialog.city.name[locale] })}
          note={
            isLastEnabled(data ?? [], dialog.city.id) ? t('admin.cityEdit.lastEnabled') : undefined
          }
          confirm={t('admin.disable')}
          failureText={busyText}
          onClose={close}
          onConfirm={() => change(dialog.city, { enabled: false }, 'disabled')}
        />
      )}
    </PanelPage>
  );
}
