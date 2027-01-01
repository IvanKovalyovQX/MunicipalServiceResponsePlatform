import type { Locale, StaffMe } from '@msrp/contracts';
import { chooseLocale, toLocale, useTranslation } from '@msrp/i18n';
import {
  AppHeader,
  AppName,
  Icon,
  LanguageSwitch,
  PageLayout,
  SideFrame,
  type IconName,
} from '@msrp/ui';
import { helpArticle, type HelpSlug } from '@msrp/ui/help';
import type { ComponentProps } from 'react';
import { Link, NavLink, useLocation } from 'react-router';
import { menuFor, type PortalPath } from './access.ts';
import { useCityText } from './city-text.ts';

const TITLES = {
  '/': 'portal.home.title',
  '/complaints': 'queue.title',
  '/complaints/unrouted': 'queue.unrouted',
  '/moderation': 'queue.label.moderation',
  '/requests': 'portal.requests.title',
  '/staff': 'portal.staff.title',
  '/statistics': 'statistics.title',
  '/help': 'help.title',
} as const satisfies Record<PortalPath, string>;
const ICONS = {
  '/': 'person',
  '/complaints': 'list',
  '/complaints/unrouted': 'flag',
  '/moderation': 'eye',
  '/requests': 'inbox',
  '/staff': 'people',
  '/statistics': 'bars',
  '/help': 'help',
} as const satisfies Record<PortalPath, IconName>;

export interface PortalHeaderProps {
  /** Absent while nobody is known to be signed in: then there is no menu. */
  readonly me?: StaffMe;
  /** Saves the language to the account. */
  readonly onLanguage?: (locale: Locale) => void;
}

export function PortalHeader({ me, onLanguage }: PortalHeaderProps) {
  const { t, i18n } = useTranslation();
  const { key } = useLocation();
  const locale = toLocale(i18n.language);
  const cityText = useCityText();
  const name = (
    <Link to="/">
      <AppName>{t('portal.name')}</AppName>
    </Link>
  );
  const language = (
    <LanguageSwitch
      label={t('app.language')}
      value={locale}
      onChange={(next) => {
        chooseLocale(i18n, next);
        onLanguage?.(next);
      }}
    />
  );
  if (!me) return <AppHeader name={name}>{language}</AppHeader>;
  return (
    <SideFrame
      // Another person gets a menu of their own, which is closed.
      key={me.id}
      {...{ name, language }}
      label={t('portal.menu')}
      menu={t('portal.menuButton')}
      place={key}
      person={
        <>
          <p>{me.name}</p>
          <p>{t(`portal.roles.${me.role}`)}</p>
          {me.city && <p>{cityText(me.city)}</p>}
        </>
      }
    >
      {menuFor(me.role).map((path) => (
        <NavLink key={path} to={path} end>
          <Icon name={ICONS[path]} />
          {t(TITLES[path])}
        </NavLink>
      ))}
    </SideFrame>
  );
}

export type PortalPageProps = PortalHeaderProps &
  Omit<ComponentProps<typeof PageLayout>, 'header' | 'appName'> & {
    /** The article about this page. */
    readonly help?: HelpSlug;
  };

export function PortalPage({ me, onLanguage, help, children, ...page }: PortalPageProps) {
  const { t, i18n } = useTranslation();
  return (
    <PageLayout
      {...page}
      header={<PortalHeader me={me} onLanguage={onLanguage} />}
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
