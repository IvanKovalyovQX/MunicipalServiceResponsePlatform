import type { AccessDecisionRequest, AccessRequest, StaffMe } from '@msrp/contracts';
import { useTranslation } from '@msrp/i18n';
import { Loaded, toLoadable } from '@msrp/ui/app';
import { ApiError } from '@msrp/ui/http';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useState, type ReactNode } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router';
import { canOpen, toPortalPath, type PortalPath } from './access.ts';
import { toRoleRequest } from './assignment.ts';
import { citiesFor, roleBlock, unitSource } from './city-options.ts';
import { PortalPage } from './portal-page.tsx';
import { useCities, useClosedCities, useUnits, withFreshUnits } from './queries.ts';
import { readyOr } from './ready-or.ts';
import { HomeScreen, NoAccessScreen } from './screens/home-screen.tsx';
import { RequestsScreen, type RequestsNotice } from './screens/requests-screen.tsx';
import { StaffScreen, type StaffNotice } from './screens/staff-screen.tsx';
import {
  api,
  forgetSession,
  listKey,
  markSignedIn,
  queryClient,
  saveLocale,
  stepPath,
  useStaffMe,
  wasSignedIn,
} from './session.ts';
import { SessionWarning } from './session-warning.tsx';
import { useWork, withoutDialog } from './work.tsx';

const hasCode = (error: unknown, ...codes: string[]) =>
  error instanceof ApiError && error.code !== undefined && codes.includes(error.code);

/** Who is at the page: `null` for nobody, nothing while it is not known. */
export function useVisitor() {
  const me = useStaffMe();
  const signedInId = me.data?.id;
  const { claim } = useWork();
  useEffect(() => {
    if (!signedInId) return;
    markSignedIn();
    claim(signedInId);
  }, [signedInId, claim]);
  return me;
}

interface ProtectedProps {
  /** The section that decides who may open the page. */
  readonly path: PortalPath;
  readonly children: (me: StaffMe) => ReactNode;
}

export function Protected({ path, children }: ProtectedProps) {
  const { t } = useTranslation();
  const { pathname, search } = useLocation();
  const me = useVisitor();
  if (me.data === null) {
    const notice = wasSignedIn() ? 'expired' : undefined;
    return <Navigate replace to={stepPath('/sign-in', toPortalPath(pathname + search), notice)} />;
  }
  if (!me.data) {
    return (
      <PortalPage title={t('portal.name')}>
        <Loaded value={toLoadable(me)}>{() => null}</Loaded>
      </PortalPage>
    );
  }
  return (
    <>
      {canOpen(me.data.role, path) ? (
        children(me.data)
      ) : (
        <NoAccessScreen me={me.data} onLanguage={saveLocale} />
      )}
      <SessionWarning staffId={me.data.id} />
    </>
  );
}

export const HomePage = () => (
  <Protected key="/" path="/">
    {(me) => <Home me={me} />}
  </Protected>
);

export const RequestsPage = () => (
  <Protected key="/requests" path="/requests">
    {(me) => <Requests me={me} />}
  </Protected>
);

export const StaffPage = () => (
  <Protected key="/staff" path="/staff">
    {(me) => <Staff me={me} />}
  </Protected>
);

function Home({ me }: { me: StaffMe }) {
  const navigate = useNavigate();
  const { clear } = useWork();
  return (
    <HomeScreen
      me={me}
      onLanguage={saveLocale}
      onSignOut={async () => {
        await api.signOut().catch((error: unknown) => {
          if (!hasCode(error, 'UNAUTHENTICATED')) throw error;
        });
        await navigate('/sign-in', { flushSync: true });
        clear();
        forgetSession();
      }}
    />
  );
}

/** A message about the last action. Its number makes a repeated message a new one. */
function useNotice<N extends { readonly id: number }>() {
  const [notice, setNotice] = useState<N>();
  const show = (next: Omit<N, 'id'>) =>
    setNotice((last) => ({ ...next, id: (last?.id ?? 0) + 1 }) as N);
  return [notice, show] as const;
}

function Requests({ me }: { me: StaffMe }) {
  const { work, update, settle } = useWork();
  const { drafts } = work(me.id);
  const [notice, show] = useNotice<RequestsNotice>();
  const requests = useQuery({
    queryKey: listKey('requests', me.id),
    queryFn: ({ signal }) => api.listPendingRequests(signal),
  });
  const cities = useCities();
  const closedCities = useClosedCities(me);
  const units = useUnits(
    Object.entries(drafts).flatMap(([id, { open, assignment }]) => {
      const request = requests.data?.find((it) => it.id === id);
      const choice = citiesFor(me, cities.data ?? [], request, readyOr(closedCities, []));
      // Nobody chooses units where no role can be saved, and they are not public.
      const isOff = !open || roleBlock(me, assignment, choice);
      return isOff ? [] : [unitSource(assignment, choice)];
    }),
  );

  const decide = async (request: AccessRequest, body: AccessDecisionRequest) => {
    const { id, name } = request;
    try {
      await withFreshUnits(api.decide(id, body));
      show({ kind: body.decision === 'APPROVE' ? 'approved' : 'rejected', name });
    } catch (error) {
      if (!hasCode(error, 'CONFLICT', 'NOT_FOUND')) throw error;
      show({ kind: 'conflict', name });
    }
    settle(me.id, (current) => ({
      ...current,
      drafts: Object.fromEntries(Object.entries(current.drafts).filter(([key]) => key !== id)),
    }));
    void queryClient.invalidateQueries({ queryKey: listKey('requests', me.id) });
  };

  return (
    <RequestsScreen
      me={me}
      onLanguage={saveLocale}
      requests={toLoadable(requests)}
      cities={cities.data ?? []}
      closedCities={closedCities}
      units={units}
      drafts={drafts}
      onDraft={(id, draft) =>
        update(me.id, (current) => ({ ...current, drafts: { ...current.drafts, [id]: draft } }))
      }
      notice={notice}
      onApprove={(request, assignment) =>
        decide(request, { decision: 'APPROVE', ...toRoleRequest(assignment) })
      }
      onReject={(request, reason) =>
        decide(request, { decision: 'REJECT', ...(reason ? { reason } : {}) })
      }
    />
  );
}

function Staff({ me }: { me: StaffMe }) {
  const { work, update, settle } = useWork();
  const { dialog } = work(me.id);
  const [notice, show] = useNotice<StaffNotice>();
  const staff = useQuery({
    queryKey: listKey('accounts', me.id),
    queryFn: ({ signal }) => api.listStaff(signal),
  });
  const cities = useCities();
  const closedCities = useClosedCities(me);
  const edited = dialog?.action === 'role' ? dialog.assignment : undefined;
  const account = staff.data?.find(({ id }) => id === dialog?.id);
  const choice = citiesFor(me, cities.data ?? [], account, readyOr(closedCities, []));
  const isOff = !edited || roleBlock(me, edited, choice);
  const units = useUnits(isOff ? [] : [unitSource(edited, choice)]);

  return (
    <StaffScreen
      me={me}
      onLanguage={saveLocale}
      staff={toLoadable(staff)}
      cities={cities.data ?? []}
      closedCities={closedCities}
      units={units}
      dialog={dialog}
      onDialog={(next) => update(me.id, (current) => ({ ...current, dialog: next }))}
      notice={notice}
      onConfirm={async ({ id, name }, confirmed) => {
        try {
          if (confirmed.action === 'role') {
            const save = api.changeRole(id, toRoleRequest(confirmed.assignment));
            await withFreshUnits(save, listKey('accounts', me.id));
          } else {
            await api.changeAccount(id, confirmed.action);
          }
          show({ kind: 'done', name });
        } catch (error) {
          if (hasCode(error, 'CONFLICT')) show({ kind: 'conflict', name });
          else if (hasCode(error, 'NOT_FOUND')) show({ kind: 'notFound', name });
          else throw error;
        }
        settle(me.id, withoutDialog(confirmed));
        void queryClient.invalidateQueries({ queryKey: listKey('accounts', me.id) });
      }}
    />
  );
}

export function NotFoundPage() {
  const { t } = useTranslation();
  return (
    <PortalPage title={t('portal.notFound')}>
      <p>{t('state.notFound')}</p>
    </PortalPage>
  );
}
