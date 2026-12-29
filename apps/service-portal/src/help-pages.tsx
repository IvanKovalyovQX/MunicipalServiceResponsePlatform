import type { StaffMe } from '@msrp/contracts';
import { toLocale, useTranslation } from '@msrp/i18n';
import {
  ArticleView,
  findArticle,
  helpArticle,
  HelpSearch,
  PUBLIC_ARTICLE,
  type HelpArticle,
} from '@msrp/ui/help';
import { Link, useParams } from 'react-router';
import { PortalPage } from './portal-page.tsx';
import { saveLocale } from './session.ts';
import { SessionWarning } from './session-warning.tsx';
import { Protected, useVisitor } from './staff-pages.tsx';

/** A link of the router: a loaded page would lose unfinished work. */
const linkTo = ({ slug, title }: HelpArticle) => <Link to={`/help/${slug}`}>{title}</Link>;

function AllArticles() {
  const { t } = useTranslation();
  return (
    <p>
      <Link to="/help">{t('help.all')}</Link>
    </p>
  );
}

export const HelpPage = () => (
  <Protected key="/help" path="/help">
    {(me) => <Help me={me} />}
  </Protected>
);

function Help({ me }: { me: StaffMe }) {
  const { t } = useTranslation();
  return (
    <PortalPage reading me={me} onLanguage={saveLocale} title={t('help.title')}>
      <HelpSearch framed role={me.role} link={linkTo} />
    </PortalPage>
  );
}

export function HelpArticlePage() {
  const { slug = '' } = useParams();
  if (slug === PUBLIC_ARTICLE) return <PublicArticle />;
  return (
    <Protected key={slug} path="/help">
      {(me) => <Article me={me} slug={slug} />}
    </Protected>
  );
}

function Article({ me, slug }: { me: StaffMe; slug: string }) {
  const { t, i18n } = useTranslation();
  const article = findArticle(toLocale(i18n.language), me.role, slug);
  return (
    <PortalPage
      reading
      me={me}
      onLanguage={saveLocale}
      title={article?.title ?? t('help.notFoundTitle')}
    >
      {!article && <p>{t('help.notFound')}</p>}
      <AllArticles />
      {article && <ArticleView framed article={article} link={linkTo} />}
    </PortalPage>
  );
}

/**
 * How to get access, for people who cannot sign in yet. It does not wait for the server, so it can
 * be read while nobody can sign in.
 */
function PublicArticle() {
  const { t, i18n } = useTranslation();
  const { data: me } = useVisitor();
  const article = helpArticle(toLocale(i18n.language), PUBLIC_ARTICLE);
  return (
    <>
      <PortalPage
        wide={!me}
        reading={!!me}
        me={me ?? undefined}
        onLanguage={me ? saveLocale : undefined}
        title={article.title}
      >
        {me ? (
          <AllArticles />
        ) : (
          <p>
            <Link to="/sign-in">{t('auth.signIn')}</Link>
          </p>
        )}
        <ArticleView framed={!!me} article={article} link={linkTo} />
      </PortalPage>
      {me && <SessionWarning staffId={me.id} />}
    </>
  );
}
