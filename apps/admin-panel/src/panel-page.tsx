import type { Locale } from '@msrp/contracts';
import { toLocale, useTranslation } from '@msrp/i18n';
import { Alert, AppHeader, Button, LanguageSwitch, PageLayout, Stack } from '@msrp/ui';
import { problemText } from '@msrp/ui/app';
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';

/** What a signed-in person can do on every page. */
export interface PersonActions {
  /** Saves the language to the account. */
  readonly onLanguage: (locale: Locale) => void;
  readonly onSignOut: () => Promise<void>;
}

export interface PanelPageProps {
  readonly title: string;
  /** Absent before sign-in. */
  readonly person?: PersonActions;
  readonly children: ReactNode;
}

export function PanelPage({ title, person, children }: PanelPageProps) {
  const { t, i18n } = useTranslation();
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<unknown>();
  const signOut = async () => {
    setPending(true);
    setFailure(undefined);
    try {
      await person?.onSignOut();
    } catch (error) {
      setFailure(error);
      setPending(false);
    }
  };
  const header = (
    <AppHeader name={<Link to="/">{t('admin.name')}</Link>}>
      <LanguageSwitch
        label={t('app.language')}
        value={toLocale(i18n.language)}
        onChange={(language) => {
          void i18n.changeLanguage(language);
          person?.onLanguage(language);
        }}
      />
      {person && (
        <Button variant="secondary" pending={pending} onClick={() => void signOut()}>
          {t('auth.signOut')}
        </Button>
      )}
    </AppHeader>
  );
  return (
    <PageLayout title={title} header={header} appName={t('admin.name')} wide={!!person}>
      <Stack>
        {failure !== undefined && <Alert kind="error">{problemText(t, failure)}</Alert>}
        {children}
      </Stack>
    </PageLayout>
  );
}
