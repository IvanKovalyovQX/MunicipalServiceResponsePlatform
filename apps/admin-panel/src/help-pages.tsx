import { toLocale, useTranslation } from '@msrp/i18n';
import { ArticleView, findArticle, HelpSearch, type HelpArticle } from '@msrp/ui/help';
import { Link, useParams } from 'react-router';
import { Protected } from './pages.tsx';
import { PanelPage, type PersonActions } from './panel-page.tsx';

/** The panel has no other readers: `Protected` lets only a platform admin in. */
const READER = 'PLATFORM_ADMIN';
const linkTo = ({ slug, title }: HelpArticle) => <Link to={`/help/${slug}`}>{title}</Link>;

export const HelpRoute = () => <Protected>{(person) => <Help person={person} />}</Protected>;

function Help({ person }: { person: PersonActions }) {
  const { t } = useTranslation();
  return (
    <PanelPage title={t('help.title')} person={person} reading>
      <HelpSearch role={READER} link={linkTo} framed />
    </PanelPage>
  );
}

export function HelpArticleRoute() {
  const { slug = '' } = useParams();
  return <Protected>{(person) => <Article key={slug} person={person} slug={slug} />}</Protected>;
}

function Article({ person, slug }: { person: PersonActions; slug: string }) {
  const { t, i18n } = useTranslation();
  const article = findArticle(toLocale(i18n.language), READER, slug);
  return (
    <PanelPage title={article?.title ?? t('help.notFoundTitle')} person={person} reading>
      {!article && <p>{t('help.notFound')}</p>}
      <p>
        <Link to="/help">{t('help.all')}</Link>
      </p>
      {article && <ArticleView article={article} link={linkTo} framed />}
    </PanelPage>
  );
}
