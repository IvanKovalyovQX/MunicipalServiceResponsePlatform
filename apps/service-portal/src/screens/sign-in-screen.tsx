import { useTranslation } from '@msrp/i18n';
import { Alert, Stack } from '@msrp/ui';
import { CredentialsForm, type Credentials } from '@msrp/ui/app';
import { PUBLIC_ARTICLE } from '@msrp/ui/help';
import { Link } from 'react-router';
import { PortalPage } from '../portal-page.tsx';
import type { SignInNotice } from '../session.ts';

const TEXTS = {
  expired: 'portal.signIn.expired',
  'step-expired': 'portal.signIn.stepExpired',
  'codes-lost': 'portal.signIn.codesLost',
} as const satisfies Record<SignInNotice, string>;

export interface SignInScreenProps {
  /** Why the person has to sign in again. */
  readonly notice?: SignInNotice;
  /** Unfinished work is kept in this tab. */
  readonly hasWork?: boolean;
  readonly onSubmit: (credentials: Credentials) => Promise<void>;
}

export function SignInScreen({ notice, hasWork, onSubmit }: SignInScreenProps) {
  const { t } = useTranslation();
  return (
    <PortalPage card title={t('auth.signInTitle')} help={PUBLIC_ARTICLE}>
      {notice && (
        <Alert kind="info">
          {t(TEXTS[notice])}
          {notice === 'expired' && hasWork && ` ${t('portal.signIn.workKept')}`}
        </Alert>
      )}
      <CredentialsForm submitLabel={t('auth.signIn')} onSubmit={onSubmit} />
      <Stack>
        <Link to="/forgot-password">{t('auth.forgot')}</Link>
        <Link to="/request-access">{t('portal.access.link')}</Link>
      </Stack>
    </PortalPage>
  );
}
