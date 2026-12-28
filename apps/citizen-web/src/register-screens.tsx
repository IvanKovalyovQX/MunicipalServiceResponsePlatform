import { useTranslation } from '@msrp/i18n';
import { Alert, Button, buttonClass } from '@msrp/ui';
import {
  CredentialsForm,
  EmailForm,
  PasswordForm,
  problemText,
  type Credentials,
} from '@msrp/ui/app';
import { useState } from 'react';
import { Link } from 'react-router';
import { ApiError } from './api.ts';
import { withReturnPath } from './return-path.ts';
import { SitePage } from './site-header.tsx';

export interface RegisterScreenProps {
  readonly returnTo: string;
  readonly onSubmit: (credentials: Credentials) => Promise<void>;
}

export function RegisterScreen({ returnTo, onSubmit }: RegisterScreenProps) {
  const { t } = useTranslation();
  return (
    <SitePage card title={t('register.title')}>
      <CredentialsForm newPassword submitLabel={t('register.submit')} onSubmit={onSubmit} />
      <p>
        <Link to={withReturnPath('/sign-in', returnTo)}>{t('auth.haveAccount')}</Link>
      </p>
    </SitePage>
  );
}

export interface CheckEmailScreenProps {
  readonly returnTo: string;
  /** Unknown when the page was opened from an expired link. */
  readonly email?: string;
  readonly onResend: (email: string) => Promise<void>;
}

export function CheckEmailScreen({ returnTo, email, onResend }: CheckEmailScreenProps) {
  const { t } = useTranslation();
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<'sent' | { error: unknown }>();
  const resend = async (address: string) => {
    setPending(true);
    setResult(undefined);
    try {
      await onResend(address);
      setResult('sent');
    } catch (error) {
      setResult({ error });
    } finally {
      setPending(false);
    }
  };
  return (
    <SitePage card title={t('confirm.checkTitle')}>
      {result === 'sent' && <Alert kind="success">{t('confirm.sentAgain')}</Alert>}
      {typeof result === 'object' && <Alert kind="error">{problemText(t, result.error)}</Alert>}
      {email ? (
        <>
          <p>{t('confirm.checkSent', { email })}</p>
          <Button variant="secondary" pending={pending} onClick={() => void resend(email)}>
            {t('confirm.sendAgain')}
          </Button>
        </>
      ) : (
        <>
          <p>{t('confirm.checkNoAddress')}</p>
          <EmailForm
            submitLabel={t('link.getNew')}
            onSubmit={async (address) => {
              setResult(undefined);
              await onResend(address);
              setResult('sent');
            }}
          />
        </>
      )}
      <p>
        <Link to={withReturnPath('/sign-in', returnTo)}>{t('auth.signIn')}</Link>
      </p>
    </SitePage>
  );
}

export interface ConfirmEmailScreenProps {
  /** Undefined when the page was opened without a link, or reloaded. */
  readonly token: string | undefined;
  /** Resolves with the page where the visitor started, already checked. */
  readonly onSubmit: (token: string, password: string) => Promise<string>;
}

/** Opening the page sends nothing: the address is confirmed only together with the password. */
export function ConfirmEmailScreen({ token, onSubmit }: ConfirmEmailScreenProps) {
  const { t } = useTranslation();
  const [returnTo, setReturnTo] = useState<string>();
  const [refused, setRefused] = useState<string>();
  const newLink = <Link to="/check-email">{t('link.getNew')}</Link>;

  if (returnTo !== undefined) {
    return (
      <SitePage card title={t('confirm.doneTitle')} focusTitle>
        <p>{t('confirm.done')}</p>
        <Link className={buttonClass()} to={withReturnPath('/sign-in', returnTo)}>
          {t('auth.signIn')}
        </Link>
      </SitePage>
    );
  }
  if (!token) {
    return (
      <SitePage card title={t('confirm.title')}>
        <Alert kind="info">{t('link.missing')}</Alert>
        <p>{newLink}</p>
      </SitePage>
    );
  }
  if (refused === token) {
    return (
      <SitePage card title={t('link.invalidTitle')} focusTitle>
        <p>{t('link.invalid')}</p>
        <p>{newLink}</p>
      </SitePage>
    );
  }
  return (
    <SitePage card title={t('confirm.title')}>
      <p>{t('confirm.intro')}</p>
      <PasswordForm
        submitLabel={t('confirm.submit')}
        wrongPassword={t('confirm.wrongPassword')}
        onSubmit={async (password) => {
          try {
            setReturnTo(await onSubmit(token, password));
          } catch (error) {
            if (!(error instanceof ApiError && error.code === 'TOKEN_INVALID')) throw error;
            setRefused(token);
          }
        }}
      />
      <p>
        <Link to="/forgot-password">{t('confirm.unknownPassword')}</Link>
      </p>
    </SitePage>
  );
}
