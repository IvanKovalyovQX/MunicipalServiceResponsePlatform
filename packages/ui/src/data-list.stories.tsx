import { useTranslation } from '@msrp/i18n';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useRef, useState } from 'react';
import { expect, screen, userEvent, within } from 'storybook/test';
import { DataList, PageLayout } from './index.ts';

interface Item {
  readonly id: string;
  readonly number: number;
}
const ITEMS: readonly Item[] = [
  { id: 'a', number: 100001 },
  { id: 'b', number: 100002 },
];

/** stage1-look-lists: the shared part alone. It knows no roles and no complaints. */
function Lists({ long = false }: { long?: boolean }) {
  const { t } = useTranslation();
  const place = useRef<HTMLDivElement>(null);
  const [opened, setOpened] = useState<number>();
  const link = ({ id, number }: Item) => (
    <a href={`#${id}`}>{t('complaint.pageNumber', { number })}</a>
  );
  const fact = long ? 'W'.repeat(100) : t('complaint.status.OPEN');
  return (
    <PageLayout broad header={null} title={t('queue.title')} appName={t('portal.name')}>
      <p role="status">{opened && t('complaint.pageNumber', { number: opened })}</p>
      <DataList
        place={place}
        label={t('queue.title')}
        order={t('list.oldestFirst')}
        columns={[t('complaint.page'), t('queue.filter.status'), t('list.place'), t('list.dates')]}
        items={ITEMS}
        cells={(item) => [link(item), fact, fact, fact]}
        card={(item) => (
          <>
            {link(item)}
            <span>{fact}</span>
          </>
        )}
        onOpen={({ number }) => setOpened(number)}
      />
    </PageLayout>
  );
}

const LINK = 'main [data-entry]:nth-child(2) a';
const meta: Meta<typeof Lists> = {
  title: 'UI/Data list',
  component: Lists,
  parameters: {
    ...{ header: true, forced: true, axeAt: [1024], focusAt: [[1024, 768]] },
    windows: [
      [1023, 768],
      [1024, 768],
      [360, 400],
    ],
    across: [
      {
        ...{ focus: LINK, from: [1280, 800], to: [1023, 768], then: LINK },
        on: [{ to: [1024, 768], then: LINK }],
      },
    ],
  },
};
export default meta;
type Story = StoryObj<typeof Lists>;

/** A table: a press beside the link opens the entry, one with a key held or on the link does not. */
export const Table: Story = {
  play: async () => {
    const table = screen.getByRole('table');
    await expect(within(table).getAllByRole('columnheader')).toHaveLength(4);
    const [, second] = within(table).getAllByRole('rowheader');
    const cell = second!.parentElement!.querySelector('td')!;
    // The numbers of the product have six digits: one line of 44 px.
    await expect(within(second!).getByRole('link').offsetHeight).toBe(44);
    const user = userEvent.setup();
    await user.keyboard('{Control>}');
    await user.click(cell);
    await user.keyboard('{/Control}');
    await user.click(within(second!).getByRole('link'));
    await expect(screen.getByRole('status')).toBeEmptyDOMElement();
    await user.click(cell);
    await expect(screen.getByRole('status')).not.toBeEmptyDOMElement();
  },
};
export const Cards: Story = {
  parameters: { windowSize: { width: 360, height: 640 } },
  play: async () => {
    const list = screen.getByRole('list');
    // stage1-look-lists AC-NFR-01: by name, because Safari takes the role of a list without markers.
    await expect(list).toHaveAttribute('role', 'list');
    const [, second] = within(list).getAllByRole('listitem');
    await userEvent.click(second!);
    await expect(screen.getByRole('status')).not.toBeEmptyDOMElement();
  },
};
export const LongTexts: Story = { args: { long: true } };
