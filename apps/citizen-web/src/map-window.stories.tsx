import type { ObjectSearchPage } from '@msrp/contracts';
import { useTranslation } from '@msrp/i18n';
import { buttonClass } from '@msrp/ui';
import { ComplaintHistory, ObjectComplaints } from '@msrp/ui/complaints';
import { open, page, ready } from '@msrp/ui/complaints/story-data';
import { ApiError } from '@msrp/ui/http';
import { ObjectSearch, ObjectWindow } from '@msrp/ui/objects';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { expect, fn, screen, userEvent, waitFor, within } from 'storybook/test';
import { MapPanel } from './map-panel.tsx';
import { MapScreen } from './map-screen.tsx';
import { boxOf, city, districts, found, house, placeholder } from './map-story-kit.tsx';
import { inRouter, resident, texts, withSession } from './story-kit.tsx';

/** stage1-look-object AC-01 to AC-03: the map page with the result of a search or with a window. */
const meta: Meta = {
  title: 'Citizen/Map window',
  decorators: [inRouter, withSession({ me: resident })],
};
export default meta;
type Story = StoryObj;

const pressed = fn();
const searching = fn<(query: string) => Promise<ObjectSearchPage>>();
interface PageProps {
  readonly isOpen?: boolean;
  readonly isKnown?: boolean;
  readonly isEmpty?: boolean;
}
function MapWithPanel({ isOpen = false, isEmpty = false }: PageProps) {
  return (
    <MapScreen map={placeholder} choice={isOpen ? 'house' : null} hasWindow={isOpen}>
      {!isEmpty && (
        <MapPanel
          cityId={city.id}
          cities={[city]}
          district={districts[0]}
          search={
            <ObjectSearch
              search={searching}
              isTooShort={(query) => query.length < 3}
              link={({ id }, content) => (
                <a href={`#${id}`} onClick={pressed}>
                  {content}
                </a>
              )}
            />
          }
        />
      )}
    </MapScreen>
  );
}

/** AC-01: what is asked for, and what then has to be in sight under the field. */
const sizes = { phone: [360, 640], lowComputer: [1280, 360] } as const;
const afterSearch = (size: keyof typeof sizes): Story => ({
  parameters: { windowSize: { width: sizes[size][0], height: sizes[size][1] } },
  render: () => <MapWithPanel />,
  play: async ({ globals }) => {
    const t = texts(globals);
    const field = screen.getByRole('textbox');
    const panel = screen.getByTestId('map-panel');
    const top = () => (size === 'phone' ? 0 : boxOf(panel).top);
    const bottom = () => (size === 'phone' ? innerHeight : boxOf(panel).bottom);
    const expectInSight = async (...elements: HTMLElement[]) => {
      for (const element of elements) {
        const box = boxOf(element);
        await expect(box.top).toBeGreaterThanOrEqual(top());
        await expect(box.bottom).toBeLessThanOrEqual(bottom());
        const hit = document.elementFromPoint(box.left + 5, (box.top + box.bottom) / 2);
        await expect(element.contains(hit)).toBe(true);
      }
    };
    const scrolled = () => scrollY + panel.scrollTop;
    const reset = async () => {
      await userEvent.clear(field);
      panel.scrollTo(0, 0);
      scrollTo(0, 0);
    };
    const ask = (query: string) => userEvent.type(field, `${query}{Enter}`);

    searching.mockResolvedValueOnce(found);
    await ask('центральна');
    const first = (await screen.findAllByRole('link', { name: /Центральна|Tsentralna/ }))[0]!;
    await waitFor(() => expectInSight(field, first));
    await expectInSight(screen.getByText(t('search.shown', { number: 12 })));
    await expect(field).toHaveFocus();
    await expect(size === 'phone' ? panel.scrollTop : scrollY).toBe(0);
    // Everything is in sight now, so the same search again moves nothing.
    const before = scrolled();
    await expect(before).toBeGreaterThan(0);
    searching.mockResolvedValueOnce(found);
    await userEvent.type(field, '{Enter}');
    await waitFor(() => expect(searching).toHaveBeenCalledTimes(2));
    await expect(scrolled()).toBe(before);

    await reset();
    searching.mockResolvedValueOnce({ items: [], nextCursor: null });
    await ask('центр-немає');
    const none = await screen.findByText(t('search.none'));
    await waitFor(() => expectInSight(field, none));

    await reset();
    searching.mockRejectedValueOnce(new ApiError(503, 'SERVICE_UNAVAILABLE'));
    await ask('центральна');
    const problem = within(await screen.findByRole('alert')).getByText(t('state.error'));
    const again = screen.getByRole('button', { name: t('state.retry') });
    await waitFor(() => expectInSight(field, problem, again));
    await expect(field).toHaveFocus();
    await expect(boxOf(problem).top - boxOf(field).bottom).toBeLessThanOrEqual(24);
    await expect(boxOf(again).top - boxOf(problem).bottom).toBeLessThanOrEqual(24);
    // Another attempt is a first answer too.
    panel.scrollTo(0, 0);
    scrollTo(0, 0);
    again.focus({ preventScroll: true });
    searching.mockResolvedValueOnce(found);
    await userEvent.keyboard('{Enter}');
    const result = (await screen.findAllByRole('link', { name: /Центральна|Tsentralna/ }))[0]!;
    await waitFor(() => expectInSight(field, result));
    await expect(result).toHaveFocus();

    await reset();
    await ask('ц');
    const mistakes = screen.getAllByText(t('search.tooShort'));
    await waitFor(() => expectInSight(field, mistakes[0]!));
    await expect(field).toHaveFocus();

    // Somebody who has gone on to another control is left alone.
    await reset();
    const late = Promise.withResolvers<ObjectSearchPage>();
    searching.mockReturnValueOnce(late.promise);
    await ask('центральна');
    screen.getByRole('link', { name: t('app.name') }).focus();
    panel.scrollTo(0, 0);
    scrollTo(0, 0);
    late.resolve(found);
    await screen.findByText(t('search.shown', { number: 12 }));
    await new Promise((done) => setTimeout(done, 50));
    await expect(scrolled()).toBe(0);
  },
  beforeEach: () => void searching.mockReset(),
});
export const SearchOnPhone = afterSearch('phone');
export const SearchOnLowComputer = afterSearch('lowComputer');

const many = Array.from({ length: 60 }, (_, index) => ({ ...open, id: `n${index}` }));
function Site({ isKnown = true, isEmpty = false }: PageProps) {
  const { t } = useTranslation();
  return (
    <>
      <MapWithPanel isOpen isEmpty={isEmpty} />
      <ObjectWindow
        object={isKnown ? ready(house) : { status: 'loading' }}
        nearby={isKnown ? ready([]) : { status: 'loading' }}
        nearbyLink={(_item, content) => <a href="#near">{content}</a>}
        submitLink={
          <a className={buttonClass()} href="#report">
            {t('complaint.submit')}
          </a>
        }
        complaints={
          isKnown && (
            <ObjectComplaints
              history={
                <ComplaintHistory
                  value={ready(page(many))}
                  link={(_item, content) => <a href="#one">{content}</a>}
                  evidence={() => null}
                />
              }
              mine={null}
            />
          )
        }
        onClose={() => undefined}
      />
    </>
  );
}

const VISIBLE = 'rgb(111, 131, 138)';
/** AC-02: at the lower edge, always of the same height, and the map from the top of the screen. */
const onPhone = (width: number, height: number, wanted: number, props: PageProps = {}): Story => ({
  parameters: { windowSize: { width, height } },
  render: () => <Site {...props} />,
  play: async () => {
    const window = screen.getByRole('dialog');
    const { left, right, top, bottom } = boxOf(window);
    await expect([left, right, bottom]).toEqual([0, innerWidth, innerHeight]);
    await expect(Math.round(bottom - top)).toBe(wanted);
    const style = getComputedStyle(window);
    await expect([style.borderTopWidth, style.borderTopColor]).toEqual(['1px', VISIBLE]);
    await expect([style.borderTopLeftRadius, style.borderTopRightRadius]).toEqual(['14px', '14px']);
    await expect(getComputedStyle(window, '::backdrop').backgroundColor).toBe('rgba(0, 0, 0, 0)');
    if (props.isKnown !== false) {
      await expect(window.scrollHeight).toBeGreaterThan(window.clientHeight);
      await expect(document.documentElement.scrollWidth).toBe(innerWidth);
    }
    const map = screen.getByTestId('map');
    await waitFor(() => expect(Math.abs(boxOf(map).top)).toBeLessThan(1));
    if (top < 1) return;
    // A tap on the strip reaches the window only, and nothing behind it takes the focus.
    const point = [180, top / 2] as const;
    await expect(document.elementFromPoint(...point)).toBe(window);
    const { scrollY: before } = globalThis;
    await userEvent.click(window);
    await expect(screen.getByRole('dialog')).toBe(window);
    await expect(globalThis.scrollY).toBe(before);
    const behind = map.querySelector('a')!;
    behind.focus();
    await expect(behind).not.toHaveFocus();
  },
});
export const OnPhone = onPhone(360, 640, 416);
export const OnPhoneLoading = onPhone(360, 640, 416, { isKnown: false });
export const OnPhoneWithoutPanel = onPhone(360, 640, 416, { isEmpty: true });
export const OnLowPhone = onPhone(360, 480, 400);
export const OnTallPhone = onPhone(360, 740, 481);
export const OnLargePhone = onPhone(390, 844, 549);
export const OnPhoneOnItsSide = onPhone(740, 360, 360);
export const OnLastWidthOfPhone = onPhone(767, 800, 520);

/** AC-02: the panel arrives after the window, as when the page is opened by a link. */
export const PanelArrivesLater: Story = {
  parameters: { windowSize: { width: 360, height: 640 } },
  render: function Late() {
    const [isEmpty, setEmpty] = useState(true);
    return (
      <>
        <button type="button" data-helper data-testid="arrive" onClick={() => setEmpty(false)}>
          {'1'}
        </button>
        <Site isEmpty={isEmpty} />
      </>
    );
  },
  play: async () => {
    const map = screen.getByTestId('map');
    await waitFor(() => expect(Math.abs(boxOf(map).top)).toBeLessThan(1));
    screen.getByTestId('arrive').click();
    await waitFor(() => expect(screen.getByTestId('map-panel').children.length).toBeGreaterThan(0));
    await new Promise((done) => setTimeout(done, 50));
    await expect(Math.abs(boxOf(map).top)).toBeLessThan(1);
  },
};

/** AC-03: the left column from top to bottom, over the header and the panel. */
const onComputer = (width: number, height: number): Story => ({
  parameters: { windowSize: { width, height } },
  render: () => <Site />,
  play: async () => {
    const window = screen.getByRole('dialog');
    const { left, top, right, bottom } = boxOf(window);
    await expect([left, top, right, bottom]).toEqual([0, 0, 408, height]);
    const style = getComputedStyle(window);
    await expect([style.borderRightWidth, style.borderRightColor]).toEqual(['1px', VISIBLE]);
    await expect([style.borderTopWidth, style.borderTopLeftRadius]).toEqual(['0px', '0px']);
    await expect(getComputedStyle(window, '::backdrop').backgroundColor).toBe('rgba(0, 0, 0, 0)');
    const panel = screen.getByTestId('map-panel');
    await expect(boxOf(panel).right).toBe(right);
    await expect(getComputedStyle(panel).borderRightColor).toBe(VISIBLE);
    await expect(scrollY).toBe(0);
  },
});
export const OnComputer = onComputer(1280, 800);
export const OnTablet = onComputer(768, 1024);
export const OnLowComputer = onComputer(960, 450);
