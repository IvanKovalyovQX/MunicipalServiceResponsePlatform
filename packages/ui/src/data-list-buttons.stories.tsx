import { useTranslation } from '@msrp/i18n';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useRef } from 'react';
import { expect, screen, within } from 'storybook/test';
import { Actions, Button, DataList, PageLayout } from './index.ts';

const ITEMS = [{ id: 'a' }, { id: 'b' }] as const;

/** stage1-look-admin-tables: entries with buttons, which lead nowhere when they are pressed beside. */
function Buttons() {
  const { t } = useTranslation();
  const place = useRef<HTMLDivElement>(null);
  const buttons = (
    <Actions>
      <Button variant="secondary">{t('common.close')}</Button>
      <Button variant="secondary">{t('common.cancel')}</Button>
    </Actions>
  );
  return (
    <PageLayout wide header={null} title={t('queue.title')} appName={t('portal.name')}>
      <DataList
        place={place}
        label={t('queue.title')}
        columns={[t('complaint.page'), t('list.dates')]}
        widths={[undefined, '20rem']}
        items={ITEMS}
        cells={() => [t('complaint.status.OPEN'), buttons]}
        card={() => (
          <>
            <h2>{t('complaint.status.OPEN')}</h2>
            {buttons}
          </>
        )}
      />
    </PageLayout>
  );
}

const SECOND = 'main [data-entry]:nth-child(2) button:nth-of-type(2)';
const meta: Meta<typeof Buttons> = {
  title: 'UI/Data list with buttons',
  component: Buttons,
  parameters: {
    ...{ header: true, forced: true, axeAt: [1024], still: true },
    across: [
      {
        ...{ focus: SECOND, from: [1280, 800], to: [1023, 768], then: SECOND },
        on: [
          { to: [1024, 768], then: SECOND },
          { to: [360, 640], then: SECOND },
        ],
      },
    ],
  },
};
export default meta;

/** AC-06: the focus stays on the second button of the second entry. Own width, no line of order. */
export const WithButtons: StoryObj<typeof Buttons> = {
  play: async () => {
    const table = screen.getByRole('table');
    await expect(within(table).getAllByRole('columnheader')[1]!.offsetWidth).toBe(320);
    await expect(document.querySelector('[data-list] > p')).toBeNull();
  },
};
