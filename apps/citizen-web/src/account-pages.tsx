import { toLocale, useTranslation } from '@msrp/i18n';
import {
  ForgotPasswordScreen,
  Loaded,
  SetPasswordScreen,
  toLoadable,
  useLinkToken,
} from '@msrp/ui/app';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { flushSync } from 'react-dom';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router';
import { AccountDeletedScreen, AccountScreen } from './account-screen.tsx';
import { ApiError } from './api.ts';
import { CheckEmailScreen, ConfirmEmailScreen, RegisterScreen } from './register-screens.tsx';
import { reopenDrafts } from './reopen-draft.ts';
import { drafts } from './report-draft.ts';
import { returnPathFrom, safeReturnPath, withReturnPath } from './return-path.ts';
import { api, registered, useMe, useSession, useSetMe } from './session.tsx';
import { SignInScreen, type SignInNotice } from './sign-in-screen.tsx';
import { SiteHeader, SitePage } from './site-header.tsx';

function toNotice(params: URLSearchParams): SignInNotice | undefined {
  const error = params.get('error');
  if (error === 'GOOGLE_EMAIL_UNVERIFIED') return 'google-unverified';
  if (error !== null) return 'google-failed';
  return params.has('reauth') ? 'reauth' : undefined;
}

export function SignInPage() {
  const returnTo = returnPathFrom(useLocation());
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { me } = useSession();
  const setMe = useSetMe();
  const providers = useQuery({
    queryKey: ['providers'],
    queryFn: ({ signal }) => api.listProviders(signal),
  });
  const notice = toNotice(params);
  // A signed-in resident comes here to sign in again before deleting the account. The reason, or the
  // error of a failed attempt, must stay on the screen.
  if (me && !notice) return <Navigate replace to={returnTo} />;
  return (
    <SignInScreen
      returnTo={returnTo}
      googleEnabled={providers.data?.google === true}
      notice={notice}
      onSubmit={async ({ email, password }) => {
        try {
          await setMe(await api.signIn(email, password));
        } catch (error) {
          // The page that sends the email again would offer only the address registered here.
          if (registered.email !== email) registered.email = undefined;
          throw error;
        }
        await navigate(returnTo, { replace: true });
      }}
    />
  );
}

export function RegisterPage() {
  const returnTo = returnPathFrom(useLocation());
  const navigate = useNavigate();
  const { i18n } = useTranslation();
  return (
    <RegisterScreen
      returnTo={returnTo}
      onSubmit={async (credentials) => {
        await api.register({ ...credentials, locale: toLocale(i18n.language), returnTo });
        // Kept in memory: a URL or the browser history would show it to the next person.
        registered.email = credentials.email;
        await navigate(withReturnPath('/check-email', returnTo));
      }}
    />
  );
}

export function CheckEmailPage() {
  return (
    <CheckEmailScreen
      returnTo={returnPathFrom(useLocation())}
      email={registered.email}
      onResend={(email) => api.resendConfirmation(email)}
    />
  );
}

export function ConfirmEmailPage() {
  return (
    <ConfirmEmailScreen
      token={useLinkToken()}
      onSubmit={async (link, password) => {
        const { returnTo } = await api.confirmEmail(link, password);
        return safeReturnPath(returnTo);
      }}
    />
  );
}

export function ForgotPasswordPage() {
  const { t } = useTranslation();
  const signIn = withReturnPath('/sign-in', returnPathFrom(useLocation()));
  return (
    <ForgotPasswordScreen
      header={<SiteHeader />}
      appName={t('app.name')}
      signIn={<Link to={signIn}>{t('auth.signIn')}</Link>}
      onSubmit={(email) => api.forgotPassword(email)}
    />
  );
}

export function ResetPasswordPage() {
  const { t } = useTranslation();
  const setMe = useSetMe();
  return (
    <SetPasswordScreen
      header={<SiteHeader />}
      appName={t('app.name')}
      title={t('recovery.newTitle')}
      token={useLinkToken()}
      signIn={<Link to="/sign-in">{t('auth.signIn')}</Link>}
      newLink={<Link to="/forgot-password">{t('link.getNew')}</Link>}
      onSubmit={async (token, password) => {
        await api.resetPassword(token, password);
        // A new password ends every session of the account; another account may be signed in here.
        await setMe(await api.getMe().catch(() => null));
      }}
    />
  );
}

export function AccountPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const me = useMe('always');
  const setMe = useSetMe();
  const [deleted, setDeleted] = useState(false);
  if (deleted) return <AccountDeletedScreen />;
  if (me.data === null) return <Navigate replace to={withReturnPath('/sign-in', '/account')} />;
  if (!me.data) {
    return (
      <SitePage title={t('auth.account')}>
        <Loaded value={toLoadable(me)}>{() => null}</Loaded>
      </SitePage>
    );
  }
  return (
    <AccountScreen
      me={me.data}
      onSignOut={async () => {
        await api.signOut().catch((error: unknown) => {
          // The session has already ended, which is what the resident asked for.
          if (!(error instanceof ApiError && error.status === 401)) throw error;
        });
        drafts.clear();
        reopenDrafts.clear();
        // Rendered at once: this page would answer a missing session by asking to sign in.
        await navigate('/', { flushSync: true });
        await setMe(null);
      }}
      onDelete={async () => {
        try {
          await api.deleteAccount();
        } catch (error) {
          if (!(error instanceof ApiError)) throw error;
          if (error.code === 'REAUTH_REQUIRED') {
            await navigate('/sign-in?reauth&returnTo=%2Faccount');
            return;
          }
          if (error.status !== 401) throw error;
          await setMe(null);
          return;
        }
        drafts.clear();
        reopenDrafts.clear();
        flushSync(() => setDeleted(true));
        await setMe(null);
      }}
    />
  );
}
