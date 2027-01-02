import type { StaffRole } from '@msrp/contracts';
import { createI18n, toLocale, useTranslation } from '@msrp/i18n';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, screen, userEvent, waitFor, within } from 'storybook/test';
import { PageLayout } from '../page.tsx';
import {
  articlesFor,
  helpArticle,
  relatedTo,
  type HelpArticle,
  type HelpSlug,
} from './articles.ts';
import { ArticleView } from './article-view.tsx';
import { HelpSearch } from './help-search.tsx';
import type { Inline } from './markdown.ts';

const link = ({ slug, title }: HelpArticle) => <a href={`/help/${slug}`}>{title}</a>;

interface Props {
  readonly role: StaffRole;
  /** The article to show instead of the list. */
  readonly slug?: HelpSlug;
}

function Help({ role, slug }: Props) {
  const { t, i18n } = useTranslation();
  const article = slug && helpArticle(toLocale(i18n.language), slug);
  return (
    <PageLayout wide header={null} appName="MSRP" title={article?.title ?? t('help.title')}>
      {article ? (
        <ArticleView article={article} link={link} />
      ) : (
        <HelpSearch role={role} link={link} />
      )}
    </PageLayout>
  );
}

const meta: Meta<typeof Help> = {
  title: 'Help',
  component: Help,
  args: { role: 'EXECUTOR' },
};
export default meta;
type Story = StoryObj<typeof Help>;
type Globals = Record<string, unknown>;

const localeOf = (globals: Globals) => toLocale(String(globals.locale));
const texts = (globals: Globals) => createI18n(localeOf(globals)).t;
const field = (globals: Globals) => screen.getByLabelText(texts(globals)('help.search'));
/** Every link of the page, so that one too many is seen. */
const links = () => screen.queryAllByRole('link').map((item) => item.getAttribute('href'));
const addresses = (...slugs: HelpSlug[]) => slugs.map((slug) => `/help/${slug}`);

const showsAll = (role: StaffRole, ...slugs: HelpSlug[]): Story => ({
  args: { role },
  play: async ({ globals }) => {
    const t = texts(globals);
    const list = screen.getByRole('navigation', { name: t('help.list') });
    await expect(links()).toEqual(addresses(...slugs));
    const titles = articlesFor(localeOf(globals), role).map(({ title }) => title);
    await expect(
      within(list)
        .getAllByRole('link')
        .map(({ textContent }) => textContent),
    ).toEqual(titles);
    await expect(field(globals)).toHaveAccessibleDescription(t('help.searchHint'));
    await expect(screen.getByRole('status')).toBeEmptyDOMElement();
  },
});
/** stage1-help-portal AC-01 DOC-02 */
export const ListExecutor = showsAll('EXECUTOR', 'complaints-executor', 'staff-access');
export const ListPlatformAdmin = showsAll(
  'PLATFORM_ADMIN',
  ...(['complaints-view', 'statistics', 'staff-management'] as const),
  ...(['panel-first-steps', 'new-city', 'map-update', 'district-boundaries'] as const),
  ...(['categories', 'departments', 'routes'] as const),
  ...(['settings', 'rejection-reasons', 'overdue-thresholds'] as const),
  ...(['staff-access', 'platform-admin-setup'] as const),
);

/** stage1-help-portal AC-05 DOC-03: typing is enough, and the number is announced. */
export const SearchFound: Story = {
  play: async ({ globals }) => {
    const t = texts(globals);
    const news = screen.getByRole('status');
    // The word stands in the title of the second article and only in the text of the first.
    await userEvent.type(field(globals), localeOf(globals) === 'en' ? 'staff' : 'доступ');
    await expect(links()).toEqual(addresses('staff-access', 'complaints-executor'));
    await expect(news).toHaveTextContent(t('help.found', { number: 2 }));
    await userEvent.type(field(globals), localeOf(globals) === 'en' ? ' camera' : ' КАМЕР');
    await expect(links()).toEqual(addresses('complaints-executor'));
    await expect(news).toHaveTextContent(t('help.found', { number: 1 }));
    // The same region from the beginning, otherwise it may not be read out.
    await expect(screen.getByRole('status')).toBe(news);
  },
};
/** stage1-help-portal AC-06 */
export const SearchNothing: Story = {
  play: async ({ globals }) => {
    const news = screen.getByRole('status');
    await userEvent.type(field(globals), 'zzz');
    await expect(news).toHaveTextContent(texts(globals)('help.none'));
    await expect(links()).toEqual([]);
    await expect(screen.queryByRole('navigation')).toBeNull();
  },
};
/** stage1-help-portal AC-06 */
export const SearchBlank: Story = {
  play: async ({ globals }) => {
    await userEvent.type(field(globals), 'zzz');
    await expect(links()).toEqual([]);
    await userEvent.clear(field(globals));
    await userEvent.type(field(globals), '   ');
    await expect(links()).toEqual(addresses('complaints-executor', 'staff-access'));
    await expect(screen.getByRole('status')).toBeEmptyDOMElement();
  },
};

function TwoLanguages(props: Props) {
  const { i18n } = useTranslation();
  const other = i18n.language === 'en' ? 'uk' : 'en';
  return (
    <>
      <button
        type="button"
        data-helper
        aria-pressed="false"
        onClick={() => void i18n.changeLanguage(other)}
      >
        {other}
      </button>
      <Help {...props} />
    </>
  );
}
/** stage1-help-portal AC-06: the text stays and is looked for in the other language. */
export const SearchKeptOnLanguageChange: Story = {
  render: (args) => <TwoLanguages {...args} />,
  play: async ({ globals }) => {
    const isUk = localeOf(globals) === 'uk';
    const [own, other] = isUk ? ['камер', 'en'] : ['camera', 'uk'];
    await userEvent.type(field(globals), own);
    await expect(links()).toEqual(addresses('complaints-executor'));
    await userEvent.click(screen.getByRole('button'));
    const t = createI18n(toLocale(other)).t;
    await expect(screen.getByLabelText(t('help.search'))).toHaveValue(own);
    await expect(screen.getByRole('status')).toHaveTextContent(t('help.none'));
    await userEvent.click(screen.getByRole('button'));
    await expect(links()).toEqual(addresses('complaints-executor'));
  },
};

const plain = (text: Inline) => text.map((part) => part.text).join('');
/** Every piece of text in the order of the file, with the element that must hold it. */
const piecesOf = ({ blocks }: HelpArticle) =>
  blocks.flatMap((block): string[] => {
    if (block.kind === 'heading') return [];
    if (block.kind === 'code') return [`CODE ${block.text}`];
    if (block.kind === 'paragraph') return [`P ${plain(block.text)}`];
    if (block.kind === 'list') {
      return block.items.map((item) => `${block.ordered ? 'OL' : 'UL'} ${plain(item)}`);
    }
    return [
      ...block.head.map((cell) => `TH ${plain(cell)}`),
      ...block.rows.flat().map((cell) => `TD ${plain(cell)}`),
    ];
  });
const boldOf = ({ blocks }: HelpArticle) =>
  blocks
    .flatMap((block) => {
      if (block.kind === 'paragraph') return [block.text];
      if (block.kind === 'list') return block.items;
      return block.kind === 'table' ? [...block.head, ...block.rows.flat()] : [];
    })
    .flat()
    .flatMap(({ text, bold }) => (bold ? [text] : []));

/** stage1-help-portal AC-02 AC-NFR-01: the whole article, without the signs of its file. */
const shows = (slug: HelpSlug): Story => ({
  args: { slug },
  play: async ({ globals }) => {
    const t = texts(globals);
    const article = helpArticle(localeOf(globals), slug);
    const main = screen.getByRole('main');
    await expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    await expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(article.title);
    const inFile = article.blocks.flatMap((block) =>
      block.kind === 'heading' ? [`H${block.level} ${block.text}`] : [],
    );
    const related = relatedTo(localeOf(globals), article);
    const onPage = [...main.querySelectorAll('h2, h3')].map(
      ({ tagName, textContent }) => `${tagName} ${textContent}`,
    );
    await expect(onPage).toEqual([
      ...inFile,
      ...(related.length > 0 ? [`H2 ${t('help.related')}`] : []),
    ]);
    await expect(links()).toEqual(addresses(...related.map((other) => other.slug)));
    const pieces = [...main.querySelectorAll('p, li, th, td, code')].filter(
      (element) => !element.closest('nav'),
    );
    await expect(
      pieces.map(({ tagName, parentElement, textContent }) => {
        const kind = tagName === 'LI' ? parentElement?.tagName : tagName;
        return `${kind} ${textContent}`;
      }),
    ).toEqual(piecesOf(article));
    await expect(
      [...main.querySelectorAll('strong')].map(({ textContent }) => textContent),
    ).toEqual(boldOf(article));
    const count = (kind: string) => article.blocks.filter((block) => block.kind === kind).length;
    await expect(main.querySelectorAll('table')).toHaveLength(count('table'));
    await expect(main.querySelectorAll('pre')).toHaveLength(count('code'));
    for (const table of main.querySelectorAll('table')) {
      await expect(table.querySelectorAll('thead th[scope=col]').length).toBeGreaterThan(1);
    }
    const copy = main.cloneNode(true) as HTMLElement;
    copy.querySelectorAll('code').forEach((code) => code.remove());
    await expect(copy.textContent).not.toMatch(/[#*|`]|---|roles:/);
  },
});
export const ComplaintsExecutor = shows('complaints-executor');
export const ComplaintsView = shows('complaints-view');
export const ComplaintsPortalAdmin = shows('complaints-portal-admin');
/** stage2-help-statistics AC-01 AC-NFR-01 */
export const Statistics: Story = {
  ...shows('statistics'),
  parameters: { windows: [[320, 800]], axeAt: [320] },
};
export const StaffManagement = shows('staff-management');
/** stage1-help-admin AC-06 */
export const PanelFirstSteps = shows('panel-first-steps');
/** stage3-new-city AC-11 */
export const NewCity = shows('new-city');
/** stage3-map-prepare AC-10 */
export const MapUpdate = shows('map-update');
/** stage3-boundary-page AC-01 */
export const DistrictBoundaries = shows('district-boundaries');
export const Categories = shows('categories');
export const Departments = shows('departments');
export const Routes = shows('routes');
export const Settings = shows('settings');
export const RejectionReasons = shows('rejection-reasons');
export const OverdueThresholds = shows('overdue-thresholds');
export const StaffAccess = shows('staff-access');
export const PlatformAdminSetup = shows('platform-admin-setup');

const PHONE = { windowSize: { width: 360, height: 640 } };
/** Wider inside than its place, with a name, and moved by the keyboard. */
const scrollsByKeyboard = async (name: string) => {
  const area = screen.getAllByRole('group', { name })[0]!;
  await expect(area.scrollWidth).toBeGreaterThan(area.clientWidth);
  await expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(innerWidth);
  await userEvent.tab();
  while (document.activeElement !== area && document.activeElement !== document.body) {
    await userEvent.tab();
  }
  await expect(area).toHaveFocus();
};
/** stage1-help-portal AC-NFR-01 NFR-02 NFR-03 */
export const WideTableAt360: Story = {
  args: { slug: 'settings' },
  parameters: PHONE,
  play: async ({ globals }) => {
    const { blocks } = helpArticle(localeOf(globals), 'settings');
    const table = blocks.findIndex(({ kind }) => kind === 'table');
    const above = blocks.slice(0, table).findLast((block) => block.kind === 'heading');
    if (above?.kind !== 'heading') throw new Error('No heading above the table');
    await scrollsByKeyboard(texts(globals)('help.table', { heading: above.text }));
  },
};
/** stage1-help-portal AC-02 AC-NFR-01: the words in angle brackets are shown as written. */
export const CommandAt360: Story = {
  args: { slug: 'platform-admin-setup' },
  parameters: PHONE,
  play: async ({ globals }) => {
    const isUk = localeOf(globals) === 'uk';
    const [address, name] = isUk ? ['<адреса>', '<ім’я>'] : ['<address>', '<name>'];
    const [create, reset] = [...screen.getByRole('main').querySelectorAll('pre code')];
    await expect(create).toHaveTextContent(`--email ${address} --name "${name}" --locale`);
    await expect(reset).toHaveTextContent(`--email ${address}`);
    const heading = screen.getAllByRole('heading', { level: 2 })[0]?.textContent ?? '';
    await scrollsByKeyboard(texts(globals)('help.command', { heading }));
  },
};
/** stage1-help-portal AC-NFR-01 NFR-03 */
export const KeyboardOnly: Story = {
  play: async ({ globals }) => {
    await userEvent.tab();
    await expect(field(globals)).toHaveFocus();
    await userEvent.keyboard(localeOf(globals) === 'uk' ? 'доступ' : 'staff');
    await waitFor(() => expect(links()).toHaveLength(2));
    for (const link of screen.getAllByRole('link')) {
      await userEvent.tab();
      await expect(link).toHaveFocus();
    }
  },
};
