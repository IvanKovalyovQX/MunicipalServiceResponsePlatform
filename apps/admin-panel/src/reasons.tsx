import type { AdminRejectionReason, LocalizedText } from '@msrp/contracts';
import { toLocale, useTranslation } from '@msrp/i18n';
import { Button, NoticePlace, StateMessage } from '@msrp/ui';
import { Loaded, problemText, toLoadable } from '@msrp/ui/app';
import { ApiError } from '@msrp/ui/http';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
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
import { ConfirmDialog } from './screens/confirm-dialog.tsx';
import { EntryList, STATE_WIDTH, StateBadge } from './screens/entry-list.tsx';
import { NameForm } from './screens/name-form.tsx';
import { ADMIN } from './session.ts';
import { useFocusBack } from './use-focus-back.ts';

/** What the page needs from the server. Stories give their own. */
export type ReasonsApi = Pick<AdminApi, 'listReasons' | 'addReason' | 'changeReason'>;

const DONE = {
  added: 'admin.reasons.added',
  saved: 'admin.saved',
  disabled: 'admin.reasons.wasDisabled',
  enabled: 'admin.reasons.wasEnabled',
} as const;
type Done = keyof typeof DONE;
type Outcome =
  | { readonly text: Done; readonly name: LocalizedText }
  | { readonly text: 'changed' | 'gone' }
  | { readonly failure: unknown };

/** The reason as it was when the dialog opened: its version is what the admin has seen. */
type Open =
  | { readonly action: 'add' }
  | { readonly action: 'edit' | 'disable'; readonly reason: AdminRejectionReason };

/** The last enabled reason of the city cannot be disabled (D-02). */
const isLastEnabled = (failure: unknown) =>
  failure instanceof ApiError &&
  failure.code === 'CONFLICT' &&
  failure.errors.some(({ field }) => field === 'enabled');

export interface ReasonsPageProps extends CityPageProps {
  readonly api: ReasonsApi;
}

/** ADM-08: the rejection reasons of a city. */
export const ReasonsPage = ({ api, ...page }: ReasonsPageProps) => (
  <CityPage {...page} help="rejection-reasons">
    {(city) => <CityReasons {...city} person={page.person} api={api} />}
  </CityPage>
);

function CityReasons(props: ShownCity & Pick<ReasonsPageProps, 'person' | 'api'>) {
  const { person, cityId, cityName, isNotOpen, api } = props;
  const { t, i18n } = useTranslation();
  const locale = toLocale(i18n.language);
  const client = useQueryClient();
  const queryKey = [ADMIN, 'reasons', cityId];
  const { data, error, refetch } = useQuery({
    queryKey,
    queryFn: ({ signal }) => api.listReasons(cityId, signal),
  });
  // An old list is not shown after a failed reading: it would contradict the last message.
  const list = toLoadable({ data: error ? undefined : data, error, refetch });
  const [dialog, setDialog] = useState<Open>();
  const [enabling, setEnabling] = useState<string>();
  /** How many attempts have ended. The message goes when the next one starts. */
  const [ended, setEnded] = useState(0);
  const [outcome, setOutcome] = useState<Outcome>();
  useFocusBack(
    dialog && {
      id: dialog.action === 'add' ? undefined : dialog.reason.id,
      label: t(dialog.action === 'add' ? 'admin.reasons.add' : `admin.${dialog.action}`),
    },
  );
  useEffect(() => {
    // The button that was used may be gone together with the state of its reason.
    if (ended > 0 && (document.activeElement ?? document.body) === document.body) goToHeading();
  }, [ended]);
  const wasOpened = useRef(false);
  useEffect(() => {
    // The button that opened the dialog goes with a list that can no longer be read.
    if (dialog) wasOpened.current = true;
    else if (error && wasOpened.current && document.activeElement === document.body) goToHeading();
  }, [dialog, error]);

  const readAgain = () => client.invalidateQueries({ queryKey });
  const end = (next: Outcome) => {
    setOutcome(next);
    setEnded((count) => count + 1);
  };
  /** Rejects when the dialog can show what is wrong. Otherwise it closes over the new list. */
  const run = async (action: () => Promise<unknown>, text: Done, name: LocalizedText) => {
    let next: Outcome = { text, name };
    setOutcome(undefined);
    try {
      await action();
    } catch (failure) {
      if (failure instanceof ApiError && failure.code === 'VERSION_CONFLICT') {
        next = { text: 'changed' };
      } else if (hasStatus(failure, 404)) next = { text: 'gone' };
      else {
        if (isLastEnabled(failure)) void readAgain();
        throw failure;
      }
    }
    await readAgain();
    // Not a dialog that was opened while "Enable" was running.
    setDialog((now) => (now === dialog ? undefined : now));
    end(next);
  };
  const change = (
    { id, version, name, enabled }: AdminRejectionReason,
    over: Partial<Pick<AdminRejectionReason, 'name' | 'enabled'>>,
    text: Done,
  ) =>
    run(() => api.changeReason(id, { version, name, enabled, ...over }), text, over.name ?? name);

  const enable = async (reason: AdminRejectionReason) => {
    setEnabling(reason.id);
    try {
      await change(reason, { enabled: true }, 'enabled');
    } catch (failure) {
      end({ failure });
    } finally {
      setEnabling(undefined);
    }
  };
  const open = (next: Open) => {
    setDialog(next);
    // A session that has ended is noticed before the typing.
    if (next.action !== 'disable') void readAgain();
  };
  const close = () => setDialog(undefined);
  const save = (name: LocalizedText) =>
    dialog?.action === 'edit'
      ? change(dialog.reason, { name }, 'saved')
      : run(() => api.addReason(cityId, { name }), 'added', name);

  const outcomeText = (shown: Outcome) => {
    if ('failure' in shown) return problemText(t, shown.failure);
    if (!('name' in shown)) return t(`admin.reasons.${shown.text}`);
    return t(DONE[shown.text], { name: shown.name[locale].trim() });
  };

  if (hasStatus(error, 404)) {
    return <CityNotReady isRefused person={person} cityName={cityName} />;
  }
  return (
    <PanelPage
      title={t('admin.reasons.title', { city: cityName })}
      person={person}
      help="rejection-reasons"
    >
      <CityLinks cityId={cityId} cityName={cityName} isNotOpen={isNotOpen} />
      <NoticePlace
        notice={
          outcome && {
            ...{ id: ended, kind: 'name' in outcome ? 'success' : 'error' },
            children: outcomeText(outcome),
          }
        }
      />
      <p className={styles.line}>{t('admin.reasons.seen')}</p>
      <p className={styles.line}>{t('admin.reasons.solved')}</p>
      <Loaded value={list}>
        {(reasons) => (
          <>
            <div>
              <Button onClick={() => open({ action: 'add' })}>{t('admin.reasons.add')}</Button>
            </div>
            {reasons.length === 0 ? (
              <StateMessage kind="empty" text={t('admin.reasons.none')} />
            ) : (
              <EntryList
                label={t('admin.reasons.link')}
                nameLabel={t('table.reason')}
                facts={[
                  {
                    label: t('admin.status'),
                    width: STATE_WIDTH,
                    of: ({ enabled }) => <StateBadge enabled={enabled} />,
                  },
                ]}
                items={reasons}
                actions={({ enabled }) => ['edit', enabled ? 'disable' : 'enable'] as const}
                enabling={enabling}
                onAction={(action, reason) => {
                  if (action === 'enable') void enable(reason);
                  else open({ action, reason });
                }}
              />
            )}
          </>
        )}
      </Loaded>
      {(dialog?.action === 'add' || dialog?.action === 'edit') && (
        <NameForm
          title={t(dialog.action === 'edit' ? 'admin.reasons.editTitle' : 'admin.reasons.newTitle')}
          note={dialog.action === 'edit' ? t('admin.reasons.newName') : undefined}
          reused={t('admin.reasons.reused')}
          name={dialog.action === 'edit' ? dialog.reason.name : undefined}
          onClose={close}
          onSave={save}
        />
      )}
      {dialog?.action === 'disable' && (
        <ConfirmDialog
          title={t('admin.reasons.disableTitle')}
          text={t('admin.reasons.disableText', { name: dialog.reason.name[locale] })}
          confirm={t('admin.disable')}
          failureText={(failure) =>
            isLastEnabled(failure) ? t('admin.reasons.lastEnabled') : undefined
          }
          onClose={close}
          onConfirm={() => change(dialog.reason, { enabled: false }, 'disabled')}
        />
      )}
    </PanelPage>
  );
}
