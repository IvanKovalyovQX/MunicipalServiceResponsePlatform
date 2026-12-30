import { useTranslation } from '@msrp/i18n';
import { DistrictMap } from '@msrp/map';
import type { BoundingBox } from '@msrp/contracts';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, within } from 'storybook/test';
import { Button, PageLayout } from '@msrp/ui';
import styles from './complaints.module.css';

const BOX: BoundingBox = [30.5, 50.4, 30.6, 50.5];
const nothing = () => undefined;

/** The real map in the place it has on the card. There are no map files, so it stays empty. */
function MapInPlace() {
  const { t } = useTranslation();
  return (
    <div className={styles.map}>
      <DistrictMap
        tilesUrl="/no-such-map.pmtiles"
        bbox={BOX}
        labels={{
          map: t('district.map'),
          zoomIn: t('map.zoomIn'),
          zoomOut: t('map.zoomOut'),
        }}
        objectId={null}
        sectionIds={null}
        view={null}
        onObjectSelect={nothing}
        onError={nothing}
      />
    </div>
  );
}
const MapOnCard = () => (
  <main>
    <MapInPlace />
  </main>
);

const meta: Meta<typeof MapOnCard> = { title: 'Staff/Complaint map', component: MapOnCard };
export default meta;

/** stage1-moderation AC-NFR-03: the frame of the focus lies inside the map, which cuts off the rest. */
export const FocusIsVisible: StoryObj<typeof MapOnCard> = {
  play: async ({ canvasElement }) => {
    const map = await within(canvasElement).findByRole('region');
    // A button of MapLibre that our maps never show. Its text would fail the check of languages.
    canvasElement.querySelector('.maplibregl-ctrl-attrib-button')?.remove();
    await userEvent.tab();
    await expect(map).toHaveFocus();
    const { outlineStyle, outlineWidth, outlineOffset } = getComputedStyle(map);
    await expect(outlineStyle).toBe('solid');
    await expect(Number.parseFloat(outlineWidth)).toBeGreaterThanOrEqual(2);
    await expect(
      Number.parseFloat(outlineWidth) + Number.parseFloat(outlineOffset),
    ).toBeLessThanOrEqual(0);
  },
};

/** stage1-look-staff-complaint AC-07: wide buttons are for the page, not for the map on it. */
export const OnAPageWithWideButtons: StoryObj<typeof MapOnCard> = {
  parameters: { windowSize: { width: 360, height: 640 } },
  render: () => (
    <PageLayout reading wideButtons header={null} title="1024" appName="1024">
      <Button>1024</Button>
      <MapInPlace />
    </PageLayout>
  ),
  play: async ({ canvasElement }) => {
    await within(canvasElement).findByRole('region');
    canvasElement.querySelector('.maplibregl-ctrl-attrib-button')?.remove();
    const [own, ...zoom] = canvasElement.querySelectorAll('button');
    await expect(own!.offsetWidth).toBe(328);
    await expect(zoom.length).toBeGreaterThan(0);
    for (const button of zoom) await expect(button.offsetWidth).toBeLessThan(50);
  },
};
