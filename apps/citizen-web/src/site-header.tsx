import { chooseLocale, toLocale, useTranslation } from '@msrp/i18n';
import { AppHeader, AppName, HeaderLinks, Icon, LanguageSwitch, PageLayout } from '@msrp/ui';
import type { ComponentProps } from 'react';
import { Link, NavLink, useLocation } from 'react-router';
import { returnPathFrom, withReturnPath } from './return-path.ts';
import { useSession } from './session.tsx';

export function SiteHeader() {
  const { t, i18n } = useTranslation();
  const { me, saveLocale } = useSession();
  const signIn = withReturnPath('/sign-in', returnPathFrom(useLocation()));
  return (
    <AppHeader
      compact
      name={
        <Link to="/">
          <AppName>{t('app.name')}</AppName>
        </Link>
      }
    >
      <LanguageSwitch
        label={t('app.language')}
        value={toLocale(i18n.language)}
        onChange={(language) => {
          chooseLocale(i18n, language);
          saveLocale(language);
        }}
      />
      <HeaderLinks>
        {me ? (
          <>
            <NavLink to="/my-complaints">
              <Icon name="list" />
              {t('complaint.mine')}
            </NavLink>
            <NavLink to="/account">
              <Icon name="person" />
              {t('auth.account')}
            </NavLink>
          </>
        ) : (
          <NavLink to={signIn}>
            <Icon name="person" />
            {t('auth.signIn')}
          </NavLink>
        )}
      </HeaderLinks>
    </AppHeader>
  );
}

type SitePageProps = Omit<ComponentProps<typeof PageLayout>, 'header' | 'appName'>;

/** Every page except the map. */
export function SitePage(props: SitePageProps) {
  const { t } = useTranslation();
  return <PageLayout {...props} header={<SiteHeader />} appName={t('app.name')} />;
}
