import { useTranslation } from '@msrp/i18n';
import { useState, type ReactNode } from 'react';
import { Alert } from '../alert.tsx';
import { ApiError } from '../http.ts';
import { PageLayout } from '../page.tsx';
import { EmailForm, PasswordForm } from './account-forms.tsx';

export interface PageFrame {
  readonly header: ReactNode;
  readonly appName: string;
}

export interface ForgotPasswordScreenProps extends PageFrame {
  readonly onSubmit: (email: string) => Promise<void>;
  /** A link to the sign-in page. */
  readonly signIn: ReactNode;
}

/** The answer is the same for any address, so that nobody learns who has an account. */
export function ForgotPasswordScreen({ onSubmit, signIn, ...frame }: ForgotPasswordScreenProps) {
  const { t } = useTranslation();
  const [sent, setSent] = useState(false);
  if (sent) {
    return (
      <PageLayout {...frame} card title={t('recovery.sentTitle')} focusTitle>
        <p>{t('recovery.sent')}</p>
        <p>{signIn}</p>
      </PageLayout>
    );
  }
  return (
    <PageLayout {...frame} card title={t('recovery.title')}>
      <p>{t('recovery.intro')}</p>
      <EmailForm
        submitLabel={t('recovery.submit')}
        onSubmit={async (email) => {
          await onSubmit(email);
          setSent(true);
        }}
      />
      <p>{signIn}</p>
    </PageLayout>
  );
}

export interface SetPasswordScreenProps extends PageFrame {
  readonly title: string;
  /** Undefined when the page was opened without a link, or reloaded. */
  readonly token: string | undefined;
  readonly onSubmit: (token: string, password: string) => Promise<void>;
  readonly signIn: ReactNode;
  /** A link to the page that sends a new link. */
  readonly newLink: ReactNode;
}

export function SetPasswordScreen(props: SetPasswordScreenProps) {
  const { title, token, onSubmit, signIn, newLink, ...frame } = props;
  const { t } = useTranslation();
  const [done, setDone] = useState(false);
  const [refused, setRefused] = useState<string>();
  if (done) {
    return (
      <PageLayout {...frame} card title={t('recovery.doneTitle')} focusTitle>
        <p>{t('recovery.done')}</p>
        <p>{signIn}</p>
      </PageLayout>
    );
  }
  if (!token) {
    return (
      <PageLayout {...frame} card title={title}>
        <Alert kind="info">{t('link.missing')}</Alert>
        <p>{newLink}</p>
      </PageLayout>
    );
  }
  if (refused === token) {
    return (
      <PageLayout {...frame} card title={t('link.invalidTitle')} focusTitle>
        <p>{t('link.invalid')}</p>
        <p>{newLink}</p>
      </PageLayout>
    );
  }
  return (
    <PageLayout {...frame} card title={title}>
      <PasswordForm
        newPassword
        submitLabel={t('recovery.save')}
        onSubmit={async (password) => {
          try {
            await onSubmit(token, password);
            setDone(true);
          } catch (error) {
            if (!(error instanceof ApiError && error.code === 'TOKEN_INVALID')) throw error;
            setRefused(token);
          }
        }}
      />
    </PageLayout>
  );
}
