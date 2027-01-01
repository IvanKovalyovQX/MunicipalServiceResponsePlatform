import { toLocale, useTranslation } from '@msrp/i18n';
import { ForgotPasswordScreen, SetPasswordScreen, toLoadable, useLinkToken } from '@msrp/ui/app';
import { ApiError } from '@msrp/ui/http';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router';
import { PortalHeader } from './portal-page.tsx';
import { useCities, useUnits, withFreshUnits } from './queries.ts';
import { RequestAccessScreen } from './screens/request-access-screen.tsx';
import { SignInScreen } from './screens/sign-in-screen.tsx';
import { RecoveryCodesScreen, SetupScreen, VerifyScreen } from './screens/two-factor-screens.tsx';
import { api, returnPathOf, stepPath, toNotice, useEnterPortal } from './session.ts';
import { useWork } from './work.tsx';

export function RequestAccessPage() {
  const { i18n } = useTranslation();
  const cities = useCities();
  const [cityId, setCityId] = useState('');
  return (
    <RequestAccessScreen
      cities={toLoadable(cities)}
      units={useUnits([{ cityId, isWaiting: false }])}
      onCity={setCityId}
      onSubmit={(form) =>
        withFreshUnits(api.requestAccess({ ...form, locale: toLocale(i18n.language) }))
      }
    />
  );
}

export function SignInPage() {
  const [params] = useSearchParams();
  const returnTo = returnPathOf(useLocation().search);
  const navigate = useNavigate();
  const { hasWork } = useWork();
  return (
    <SignInScreen
      notice={toNotice(params.get('notice'))}
      hasWork={hasWork}
      onSubmit={async ({ email, password }) => {
        const { next } = await api.signIn(email, password);
        await navigate(stepPath(next === 'SETUP' ? '/2fa/setup' : '/2fa', returnTo));
      }}
    />
  );
}

const isStepOver = (error: unknown) => error instanceof ApiError && error.code === 'TOKEN_INVALID';

/** Runs a second-factor action and starts again from the password if the step is over. */
function useStep() {
  const returnTo = returnPathOf(useLocation().search);
  const navigate = useNavigate();
  const run = async (action: () => Promise<void>) => {
    try {
      await action();
    } catch (error) {
      if (!isStepOver(error)) throw error;
      await navigate(stepPath('/sign-in', returnTo, 'step-expired'), { replace: true });
    }
  };
  return { returnTo, navigate, run };
}

export function SetupPage() {
  const { returnTo, navigate, run } = useStep();
  const { setCodes } = useWork();
  // One request per visit: every call replaces the key, so a repeated one would spoil the QR code.
  const setup = useQuery({
    queryKey: ['two-factor-setup'],
    queryFn: () => api.setUpTwoFactor(),
    staleTime: Infinity,
    gcTime: 0,
    retry: false,
    refetchOnReconnect: false,
  });
  if (isStepOver(setup.error)) {
    return <Navigate replace to={stepPath('/sign-in', returnTo, 'step-expired')} />;
  }
  return (
    <SetupScreen
      setup={toLoadable(setup)}
      onSubmit={(code) =>
        run(async () => {
          const { codes } = await api.confirmTwoFactor(code);
          setCodes(codes);
          await navigate(stepPath('/recovery-codes', returnTo), { replace: true });
        })
      }
    />
  );
}

export function RecoveryCodesPage() {
  const { returnTo, run } = useStep();
  const { codes, setCodes } = useWork();
  const enter = useEnterPortal(returnTo);
  // Shown once: after a reload they are gone, and setup starts again (DF-20).
  if (!codes) return <Navigate replace to={stepPath('/sign-in', returnTo, 'codes-lost')} />;
  return (
    <RecoveryCodesScreen
      codes={codes}
      onSaved={() =>
        run(async () => {
          await enter(await api.acknowledgeCodes());
          setCodes(undefined);
        })
      }
    />
  );
}

export function VerifyPage() {
  const { returnTo, run } = useStep();
  const enter = useEnterPortal(returnTo);
  return (
    <VerifyScreen
      onSubmit={(factor) => run(async () => enter(await api.verifyTwoFactor(factor)))}
    />
  );
}

export function ForgotPasswordPage() {
  const { t } = useTranslation();
  return (
    <ForgotPasswordScreen
      header={<PortalHeader />}
      appName={t('portal.name')}
      signIn={<Link to="/sign-in">{t('auth.signIn')}</Link>}
      onSubmit={(email) => api.forgotPassword(email)}
    />
  );
}

export function SetPasswordPage() {
  const { t } = useTranslation();
  return (
    <SetPasswordScreen
      header={<PortalHeader />}
      appName={t('portal.name')}
      title={t('recovery.newTitle')}
      token={useLinkToken()}
      signIn={<Link to="/sign-in">{t('auth.signIn')}</Link>}
      newLink={<Link to="/forgot-password">{t('link.getNew')}</Link>}
      onSubmit={(token, password) => api.setPassword(token, password)}
    />
  );
}
