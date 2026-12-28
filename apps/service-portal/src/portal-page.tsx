import type { Locale, StaffRole } from '@msrp/contracts';
import { toLocale, useTranslation } from '@msrp/i18n';
import { AppHeader, AppName, HeaderLinks, LanguageSwitch, PageLayout } from '@msrp/ui';
import { helpArticle, type HelpSlug } from '@msrp/ui/help';
import type { ComponentProps } from 'react';
import { Link, NavLink } from 'react-router';
import { menuFor, type PortalPath } from './access.ts';

const TITLES = {
  '/': 'portal.home.title',
  '/complaints': 'queue.title',
  '/complaints/unrouted': 'queue.unrouted',
  '/moderation': 'queue.label.moderation',
  '/requests': 'portal.requests.title',
  '/staff': 'portal.staff.title',
  '/help': 'help.title',
} as const satisfies Record<PortalPath, string>;

export interface PortalHeaderProps {
  /** Absent before sign-in: then there is no menu. */
  readonly role?: StaffRole;
  /** Saves the language to the account. */
  readonly onLanguage?: (locale: Locale) => void;
}

export function PortalHeader({ role, onLanguage }: PortalHeaderProps) {
  const { t, i18n } = useTranslation();
  return (
    <AppHeader
      name={
        <Link to="/">
          <AppName>{t('portal.name')}</AppName>
        </Link>
      }
    >
      {role && (
        <HeaderLinks label={t('portal.menu')}>
          {menuFor(role).map((path) => (
            <NavLink key={path} to={path} end>
              {t(TITLES[path])}
            </NavLink>
          ))}
        </HeaderLinks>
      )}
      <LanguageSwitch
        label={t('app.language')}
        value={toLocale(i18n.language)}
        onChange={(language) => {
          void i18n.changeLanguage(language);
          onLanguage?.(language);
        }}
      />
    </AppHeader>
  );
}

export type PortalPageProps = PortalHeaderProps &
  Omit<ComponentProps<typeof PageLayout>, 'header' | 'appName'> & {
    /** The article about this page. */
    readonly help?: HelpSlug;
  };

export function PortalPage({ role, onLanguage, help, children, ...page }: PortalPageProps) {
  const { t, i18n } = useTranslation();
  return (
    <PageLayout
      {...page}
      header={<PortalHeader role={role} onLanguage={onLanguage} />}
      appName={t('portal.name')}
    >
      {help && (
        // A new tab: what is typed on this page stays.
        <p>
          <Link to={`/help/${help}`} target="_blank">
            {t('help.link', { title: helpArticle(toLocale(i18n.language), help).title })}
          </Link>
        </p>
      )}
      {children}
    </PageLayout>
  );
}
