import type { Locale } from '@msrp/contracts';
import { chooseLocale, toLocale, useTranslation } from '@msrp/i18n';
import {
  Alert,
  AppHeader,
  AppName,
  Button,
  HeaderLinks,
  LanguageSwitch,
  PageLayout,
  Stack,
} from '@msrp/ui';
import { problemText } from '@msrp/ui/app';
import { helpArticle, type HelpSlug } from '@msrp/ui/help';
import { useState, type ReactNode } from 'react';
import { Link, NavLink } from 'react-router';
import type { UnsavedCity } from './boundary-work.ts';
import { ConfirmDialog } from './screens/confirm-dialog.tsx';

/** What a signed-in person can do on every page. */
export interface PersonActions {
  /** Saves the language to the account. */
  readonly onLanguage: (locale: Locale) => void;
  readonly onSignOut: () => Promise<void>;
  /** What signing out would lose. */
  readonly unsaved?: readonly UnsavedCity[];
}

export interface PanelPageProps {
  readonly title: string;
  /** For a page before sign-in. */
  readonly card?: boolean;
  /** One column for reading, narrower than the other pages. */
  readonly reading?: boolean;
  /** Absent before sign-in. */
  readonly person?: PersonActions;
  /** Whether this person may read the help: every signed-in person but those without access. */
  readonly hasHelp?: boolean;
  /** The article about this page. */
  readonly help?: HelpSlug;
  readonly children: ReactNode;
}

export function PanelPage(props: PanelPageProps) {
  const { title, card, reading = false, person, hasHelp = !!person, help, children } = props;
  const { t, i18n } = useTranslation();
  const locale = toLocale(i18n.language);
  const unsaved = person?.unsaved ?? [];
  const [asking, setAsking] = useState(false);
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
    <AppHeader
      name={
        <Link to="/">
          <AppName>{t('admin.name')}</AppName>
        </Link>
      }
    >
      {hasHelp && (
        <HeaderLinks>
          <NavLink to="/help" end>
            {t('help.title')}
          </NavLink>
        </HeaderLinks>
      )}
      <LanguageSwitch
        label={t('app.language')}
        value={toLocale(i18n.language)}
        onChange={(language) => {
          chooseLocale(i18n, language);
          person?.onLanguage(language);
        }}
      />
      {person && (
        <Button
          variant="secondary"
          pending={pending}
          onClick={() => (unsaved.length > 0 ? setAsking(true) : void signOut())}
        >
          {t('auth.signOut')}
        </Button>
      )}
    </AppHeader>
  );
  return (
    <PageLayout
      title={title}
      header={header}
      appName={t('admin.name')}
      wide={!!person && !reading}
      reading={reading}
      card={card}
    >
      <Stack>
        {help && (
          // A new tab: what is typed on this page stays.
          <Link to={`/help/${help}`} target="_blank">
            {t('help.link', { title: helpArticle(toLocale(i18n.language), help).title })}
          </Link>
        )}
        {failure !== undefined && <Alert kind="error">{problemText(t, failure)}</Alert>}
        {children}
      </Stack>
      {person && asking && (
        <ConfirmDialog
          title={t('admin.boundary.edit.signOutTitle')}
          text={t('admin.boundary.edit.signOutText', {
            cities: unsaved.map(({ name }) => name[locale]).join(', '),
          })}
          confirm={t('auth.signOut')}
          onClose={() => setAsking(false)}
          onConfirm={person.onSignOut}
        />
      )}
    </PageLayout>
  );
}
