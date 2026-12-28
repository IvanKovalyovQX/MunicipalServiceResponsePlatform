import { toLocale, useTranslation } from '@msrp/i18n';
import { Alert, Button, buttonClass, Divider, Stack } from '@msrp/ui';
import { CredentialsForm, type Credentials } from '@msrp/ui/app';
import { useState } from 'react';
import { Link } from 'react-router';
import { googlePath, withReturnPath } from './return-path.ts';
import { SitePage } from './site-header.tsx';

/** Why the visitor is here, when it is not their own choice. */
export type SignInNotice = 'google-failed' | 'google-unverified' | 'reauth';

export interface SignInScreenProps {
  readonly returnTo: string;
  readonly googleEnabled: boolean;
  readonly notice?: SignInNotice;
  readonly onSubmit: (credentials: Credentials) => Promise<void>;
}

const NOTICES = {
  'google-failed': 'auth.googleFailed',
  'google-unverified': 'auth.googleUnverified',
  reauth: 'auth.reauth',
} as const;

export function SignInScreen({ returnTo, googleEnabled, notice, onSubmit }: SignInScreenProps) {
  const { t, i18n } = useTranslation();
  const [diia, setDiia] = useState(false);
  return (
    <SitePage card title={t('auth.signInTitle')}>
      {notice && <Alert kind={notice === 'reauth' ? 'info' : 'error'}>{t(NOTICES[notice])}</Alert>}
      {/* It may arrive after the form is in use, so the form keeps its place below it. */}
      {googleEnabled && (
        <>
          <a
            className={buttonClass('secondary')}
            href={googlePath(returnTo, toLocale(i18n.language))}
          >
            {t('auth.google')}
          </a>
          <Divider>{t('auth.orByEmail')}</Divider>
        </>
      )}
      <CredentialsForm
        submitLabel={t('auth.signIn')}
        // The same for everybody, so it does not tell which accounts exist (DF-05).
        refused={
          <>
            <span>{t('auth.refused')}</span>
            <Link to={withReturnPath('/check-email', returnTo)}>{t('auth.confirmAgain')}</Link>
          </>
        }
        onSubmit={onSubmit}
      />
      <Button variant="secondary" onClick={() => setDiia(true)}>
        {t('auth.diia')}
      </Button>
      <div role="status">{diia && t('auth.diiaSoon')}</div>
      <Stack>
        <Link to={withReturnPath('/register', returnTo)}>{t('auth.noAccount')}</Link>
        <Link to={withReturnPath('/forgot-password', returnTo)}>{t('auth.forgot')}</Link>
      </Stack>
    </SitePage>
  );
}
