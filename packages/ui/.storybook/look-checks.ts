import type { Page } from 'playwright';
import { listProblems } from './list-checks.ts';

/** What a story asks for in its `parameters` (stage1-look-base, test plan R1 to R6). */
export interface LookParameters {
  /** The page stands in the card of the pages before sign-in, or must not. */
  readonly card?: boolean;
  /** The header is a part of what is checked: focus, narrow window. */
  readonly header?: boolean;
  /** A modal window is open, and it is what is checked instead of the page behind it. */
  readonly window?: boolean;
  /** Sizes to which the page is turned one after the other. What is typed and chosen has to stay. */
  readonly turns?: readonly (readonly [width: number, height: number])[];
  /** Forced colours are checked. */
  readonly forced?: boolean;
  /** Every button changes under the pointer, unless it does nothing. */
  readonly hover?: boolean;
  /** More sizes at which nothing may be cut off or covered, also with larger text spacing. */
  readonly windows?: readonly (readonly [width: number, height: number])[];
  /** More sizes for the walk with the Tab key. */
  readonly focusAt?: readonly (readonly [width: number, height: number])[];
  /** Below 1024 px the menu of the header is open, and stays open at every size. */
  readonly menu?: 'open';
  /** Where the focus is before the window gets another width, and where it is after that. */
  readonly across?: readonly {
    readonly focus: string;
    readonly from: readonly [width: number, height: number];
    readonly to: readonly [width: number, height: number];
    readonly then: string;
    /** More widths after that, while nothing else moves the focus. */
    readonly on?: readonly {
      readonly to: readonly [width: number, height: number];
      readonly then: string;
    }[];
  }[];
  /** A window lies over the open menu of the header. Escape closes the window only. */
  readonly escape?: boolean;
  /** Entries open where they are pressed: `checkPresses`. */
  readonly presses?: boolean;
  /** An empty date field that is half typed while the width changes: `checkHalfTyped`. */
  readonly halfTyped?: string;
  /** Entries do not look as if they can be pressed: `checkStill`. */
  readonly still?: boolean;
  /** Another width while a window is open or an answer is awaited: `checkRounds`. */
  readonly rounds?: readonly Round[];
  /** More widths for everything that is checked at 360 and 1280 px, with axe. */
  readonly axeAt?: readonly number[];
}

type Size = readonly [width: number, height: number];
/** Something begins at one width, goes on at others and ends there. Selectors are for Playwright. */
export interface Round {
  readonly at: Size;
  /** The button that begins it, pressed with Enter. */
  readonly open: string;
  /** Typed into the first field of the window. */
  readonly type?: string;
  /** A button of the window that is refused, before the width changes. */
  readonly refused?: string;
  /** There is no window: the focus stays on this, and one more press sends nothing. */
  readonly pending?: string;
  readonly to: readonly Size[];
  /** What ends it. A `[data-helper]` of the story is pressed without taking the focus. */
  readonly leave: string;
  readonly then: string;
}

/** From this width a menu is a column beside the page. */
const WIDE = 1024;
const MENU = 'header:not(main *) button[aria-expanded]';

/** Another size, at which the open menu is open again: a wide window has closed it. */
export async function setSize(
  page: Page,
  look: LookParameters,
  [width, height]: readonly [number, number],
): Promise<void> {
  await page.setViewportSize({ width, height });
  // A page that changes its parts in a script has drawn them after that.
  await page.evaluate(
    () =>
      new Promise<void>((done) =>
        requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(done))),
      ),
  );
  fail(`${width} x ${height}`, await page.evaluate(listProblems, WIDE));
  if (look.menu !== 'open' || width >= WIDE) return;
  const isOpen = await page.evaluate(async (menu) => {
    const next = () => new Promise((done) => requestAnimationFrame(() => setTimeout(done)));
    await next();
    const button = document.querySelector<HTMLElement>(menu);
    if (button?.ariaExpanded === 'false') button.click();
    await next();
    return button?.checkVisibility() === true && button.ariaExpanded === 'true';
  }, MENU);
  if (!isOpen) throw new Error(`Look at ${width} x ${height}: the menu does not open`);
}

/** More stops than any page has. */
const MOST_STOPS = 200;

const isSafari = (page: Page) => page.context().browser()?.browserType().name() === 'webkit';

const fail = (where: string, problems: readonly string[]) => {
  if (problems.length > 0) throw new Error(`Look at ${where}: ${problems.join(' | ')}`);
};

/** R1 and R2: sizes of texts, buttons and fields. */
function sizes(): string[] {
  const problems: string[] = [];
  const root = document.querySelector('#storybook-root');
  if (!root) return problems;
  const isShown = (element: Element) => {
    const { width, height } = element.getBoundingClientRect();
    return width > 1 && height > 1 && element.checkVisibility();
  };
  const size = (element: Element) => Number.parseFloat(getComputedStyle(element).fontSize);
  // `data-helper` marks controls that a story adds for itself. No application has them.
  const outside = '[class*="maplibregl"], [data-helper], option, svg';
  // Names of the classes for hints, notes and marks. Everything else is ordinary text.
  const small = /_(?:hint|note|divider|badge|mark|status)_/;

  for (const heading of root.querySelectorAll('h1')) {
    const isPage = /_page_/.test(heading.closest('main')?.className ?? '');
    const wanted = !isPage ? 22 : innerWidth < 768 ? 24 : 28;
    if (isShown(heading) && size(heading) !== wanted) problems.push(`h1 is ${size(heading)}px`);
  }
  const texts = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (texts.nextNode()) {
    const element = texts.currentNode.parentElement;
    const text = texts.currentNode.textContent?.trim();
    if (!element || !text || element.closest(outside) || !isShown(element)) continue;
    const isSmall =
      element.closest('dt') !== null || small.test(element.closest('[class]')?.className ?? '');
    const least = isSmall ? 14 : 16;
    if (size(element) < least) problems.push(`"${text.slice(0, 30)}" is ${size(element)}px`);
  }
  const controls =
    'button, select, textarea, input, a[class*="_button_"], label[class*="_button_"]';
  for (const control of root.querySelectorAll<HTMLElement>(controls)) {
    if (control.closest(outside) || !isShown(control)) continue;
    if (control.matches('[type="checkbox"], [type="radio"], [type="file"]')) continue;
    const { height } = control.getBoundingClientRect();
    if (height < 43.9)
      problems.push(`${control.tagName} "${control.textContent}" is ${height}px high`);
    if (!control.matches('button') && size(control) < 16)
      problems.push(`${control.tagName} has small text`);
  }
  return problems;
}

/** R3: the card, or none. */
function cardProblems(wanted: boolean): string[] {
  const main = document.querySelector('main');
  if (!main) return wanted ? ['no page'] : [];
  const style = getComputedStyle(main);
  const hasEdge = style.borderTopWidth !== '0px' || style.boxShadow !== 'none';
  if (!wanted) return hasEdge ? ['a card where none belongs'] : [];
  const problems: string[] = [];
  const box = main.getBoundingClientRect();
  const page = document.documentElement.clientWidth;
  if (style.borderTopWidth !== '1px') problems.push('no edge');
  if (box.width > 440) problems.push(`the card is ${box.width}px wide`);
  if (Math.abs(box.left - (page - box.right)) > 1) problems.push('the card is not in the middle');
  const header = document.querySelector('header')?.getBoundingClientRect();
  if (!header || header.bottom > box.top) problems.push('the header is not above the card');
  if (!main.querySelector('h1')) problems.push('no heading in the card');
  for (const element of [main, ...main.querySelectorAll('*')]) {
    const { overflowX, clipPath } = getComputedStyle(element);
    if (overflowX === 'hidden' && clipPath === 'none' && !element.closest('svg')) {
      problems.push(`${element.tagName} cuts off`);
    }
  }
  for (const link of main.querySelectorAll('a')) {
    const { height } = link.getBoundingClientRect();
    if (height < 43.9) problems.push(`link "${link.textContent}" is ${height}px high`);
  }
  return problems;
}

interface Box {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

interface Stop {
  readonly name: string;
  readonly problems: readonly string[];
  /** In the list that scrolls, or else on the page. */
  readonly box: Box;
  /** The content of a tab. The stops in it come after it, and stand inside it. */
  readonly isPanel: boolean;
  /** The list that scrolls, which stands for its content when the focus enters or leaves it. */
  readonly list?: {
    readonly id: string;
    readonly box: Box;
    /** The window around it that scrolls as well. */
    readonly outer?: string;
  };
  readonly part: 'header' | 'main' | 'other';
  /** The header is a column, and the page stands to its right. */
  readonly isColumn: boolean;
}

/** The element with the focus: its place on the page, and whether its frame is whole. */
function focusStop(seen: number): Stop | 'same' | undefined {
  const element = document.activeElement;
  // Back from the first control the focus leaves the window, which then stands for the browser.
  if (!element || element.matches('body, dialog')) return undefined;
  // A date has several places inside, and all of them are one stop.
  if (element.getAttribute('data-stop') === document.body.dataset.lastStop) return 'same';
  if (element.hasAttribute('data-stop')) return undefined;
  element.setAttribute('data-stop', String(seen));
  document.body.dataset.lastStop = String(seen);
  const problems: string[] = [];
  const style = getComputedStyle(element);
  const box = element.getBoundingClientRect();
  if (`${style.outlineStyle} ${style.outlineWidth} ${style.outlineOffset}` !== 'solid 3px 2px') {
    problems.push('has no focus frame');
  }
  const frame = {
    left: box.left - 5,
    right: box.right + 5,
    top: box.top - 5,
    bottom: box.bottom + 5,
  };
  if (frame.left < 0 || frame.right > document.documentElement.clientWidth)
    problems.push('its frame leaves the page');
  const height = frame.bottom - frame.top;
  // The content of a tab can be higher than its window. Its frame is then seen at the sides.
  const isHigher = (place: Element) =>
    element.matches('[role="tabpanel"], textarea') && height > place.clientHeight;
  const open = [...document.querySelectorAll('dialog:modal')].at(-1);
  const isLow = height <= innerHeight && !(open && isHigher(open));
  if (isLow && (frame.top < 0 || frame.bottom > innerHeight))
    problems.push('its frame is not wholly in the window');
  for (let at = element.parentElement; at && at !== document.body; at = at.parentElement) {
    if (getComputedStyle(at).overflowX === 'visible') continue;
    const { left, right, top, bottom } = at.getBoundingClientRect();
    const isOut = !isHigher(at) && (frame.top < top || frame.bottom > bottom);
    if (frame.left < left || frame.right > right || isOut) {
      problems.push(`${at.tagName} cuts off its frame`);
    }
  }
  const isRaised = style.position !== 'static' && Number(style.zIndex) >= 1;
  const [x, y] = [(box.left + box.right) / 2, (box.top + box.bottom) / 2];
  for (const [left, top] of [
    [box.left - 3.5, y],
    [box.right + 3.5, y],
    [x, box.top - 3.5],
    [x, box.bottom + 3.5],
  ] as const) {
    // Above or below its window there is no frame to be seen.
    if (!isLow && top !== y) continue;
    const hit = document.elementFromPoint(left, top);
    if (!hit || isRaised || hit.contains(element) || element.contains(hit)) continue;
    const isPainted = !/^(?:transparent|rgba\(.*, 0\))$/.test(
      getComputedStyle(hit).backgroundColor,
    );
    if (isPainted) problems.push(`${hit.tagName} covers its frame`);
  }
  // Backwards the focus comes first to a button inside the player, which the browser draws.
  const isInPlayer = element.matches('video') && !element.matches(':focus-visible');
  const scrollers = [
    ...document.querySelectorAll(
      'header:not(main *), header:not(main *) *, main *, dialog:modal, dialog:modal *',
    ),
  ].filter(
    (at) =>
      at !== element &&
      at.contains(element) &&
      at.scrollHeight > at.clientHeight &&
      getComputedStyle(at).overflowY === 'auto',
  );
  const scroller = scrollers.at(-1);
  const outer = scrollers.slice(0, -1);
  const down = (places: readonly Element[]) =>
    places.reduce((sum, { scrollTop }) => sum + scrollTop, scrollY);
  const onPage = ({ left, right, top, bottom }: DOMRect, down: number) => ({
    left,
    right,
    top: top + down,
    bottom: bottom + down,
  });
  for (const [index, at] of scrollers.entries()) at.id ||= `list-${seen}-${index}`;
  const header = document.querySelector('header:not(main *)');
  const main = document.querySelector('main');
  const isColumn =
    !!header &&
    !!main &&
    header.getBoundingClientRect().right <= main.getBoundingClientRect().left + 1;
  return {
    name: `${element.tagName} "${(element.textContent || element.getAttribute('name') || '').slice(0, 30)}"`,
    problems: isInPlayer ? [] : problems,
    isPanel: element.matches('[role="tabpanel"]'),
    part: header?.contains(element) ? 'header' : main?.contains(element) ? 'main' : 'other',
    isColumn,
    box: onPage(box, down(scrollers)),
    list: scroller && {
      id: scroller.id,
      box: onPage(scroller.getBoundingClientRect(), down(outer)),
      outer: outer.at(-1)?.id,
    },
  };
}

/** The window itself can take the focus, before its first control or after its last one. */
function windowFrame(): string[] {
  const open = document.activeElement;
  if (!open?.matches('dialog:modal')) return [];
  const { outlineStyle, outlineWidth, outlineOffset } = getComputedStyle(open);
  const out = Number.parseFloat(outlineWidth) + Number.parseFloat(outlineOffset);
  const { left, right, top, bottom } = open.getBoundingClientRect();
  const isWhole =
    outlineStyle === 'solid' &&
    Math.min(left - out, top - out) >= -0.5 &&
    right + out <= document.documentElement.clientWidth + 0.5 &&
    bottom + out <= innerHeight + 0.5;
  return isWhole ? [] : ['the frame of the window itself is not wholly in sight'];
}

/** What the Tab key has to reach: a group of radio buttons or tabs is one stop. */
function missedStops(): string[] {
  const missed: string[] = [];
  const groups = new Set<string>();
  const controls = 'a[href], button, input, select, textarea, summary, [role="tab"]';
  for (const element of document.querySelectorAll<HTMLElement>(controls)) {
    const isUsable =
      element.checkVisibility({ visibilityProperty: true }) &&
      !element.matches(':disabled') &&
      !element.closest('[inert], [data-helper], [class*="maplibregl"]');
    // Behind an open window nothing takes the focus, also in another window.
    const open = [...document.querySelectorAll('dialog:modal')].at(-1);
    if (!isUsable || (open && !open.contains(element))) continue;
    const isRadio = element.matches('[type="radio"]');
    const group = isRadio
      ? `radio ${element.getAttribute('name')}`
      : element.closest('[role="tablist"]') && 'tabs';
    if (group) {
      if (groups.has(group)) continue;
      groups.add(group);
      const members = [
        ...document.querySelectorAll(
          isRadio
            ? `[type="radio"][name="${CSS.escape(element.getAttribute('name') ?? '')}"]`
            : '[role="tab"]',
        ),
      ];
      if (members.some((member) => member.hasAttribute('data-stop'))) continue;
    } else if (element.hasAttribute('data-stop')) continue;
    missed.push(`Tab does not reach ${element.tagName} "${element.textContent?.slice(0, 30)}"`);
  }
  return missed;
}

/** Where a stop is, in the terms in which the other one is measured too. */
function placeBeside({ box, list }: Stop, { list: other }: Stop): Box {
  return !list || list.id === other?.id || list.id === other?.outer ? box : list.box;
}

/** R4: with the Tab key through the page or the open window, or back from its end. */
async function checkFocus(page: Page, where: string, isBack = false): Promise<void> {
  await page.evaluate((isBack) => {
    (document.activeElement as HTMLElement | null)?.blur();
    // Tab starts from the top, wherever the story has left the focus.
    const start = document.createElement('span');
    start.tabIndex = -1;
    start.id = 'tab-start';
    // It takes no place among the parts of a window.
    start.style.position = 'absolute';
    const place = [...document.querySelectorAll('dialog:modal')].at(-1) ?? document.body;
    if (isBack) place.append(start);
    else place.prepend(start);
    start.focus();
  }, isBack);
  // Safari goes to links only with Option, unless its settings say otherwise.
  const key = `${isBack ? 'Shift+' : ''}${isSafari(page) ? 'Alt+Tab' : 'Tab'}`;
  const stops: Stop[] = [];
  for (let count = 0; ; count += 1) {
    if (count === MOST_STOPS) throw new Error(`Look at ${where}: the focus never leaves`);
    await page.keyboard.press(key);
    const stop = await page.evaluate(focusStop, count);
    if (!stop) break;
    if (stop !== 'same') stops.push(stop);
  }
  const missed = [...(await page.evaluate(missedStops)), ...(await page.evaluate(windowFrame))];
  await page.evaluate(() => {
    document.querySelector('#tab-start')?.remove();
    delete document.body.dataset.lastStop;
    document
      .querySelectorAll('[data-stop]')
      .forEach((element) => element.removeAttribute('data-stop'));
    (document.activeElement as HTMLElement | null)?.blur();
    scrollTo(0, 0);
    document.querySelectorAll('dialog:modal').forEach((open) => open.scrollTo(0, 0));
  });
  if (stops.length === 0) throw new Error(`Look at ${where}: nothing takes the focus`);
  fail(where, missed);
  fail(
    where,
    stops.flatMap(({ name, problems }) => problems.map((problem) => `${name} ${problem}`)),
  );
  if (isBack) return;
  const jumps = stops.slice(1).filter((stop, index) => {
    const last = stops[index]!;
    // From the end of the column to the top of the page beside it, and never back.
    if (stop.isColumn && last.part !== stop.part) {
      if (last.part === 'header' && stop.part === 'main') return false;
      if (last.part === 'main' && stop.part === 'header') return true;
    }
    const box = placeBeside(stop, last);
    const before = placeBeside(last, stop);
    const isBelow = box.top >= before.bottom - 2;
    const isBeside = box.left >= before.right - 2 && box.bottom > before.top;
    const isInside = last.isPanel && box.top >= before.top && box.bottom <= before.bottom;
    return !isBelow && !isBeside && !isInside;
  });
  fail(
    where,
    jumps.map(({ name }) => `the focus jumps back to ${name}`),
  );
}

/** Nothing leaves the window, is cut off or stands over another control. */
function squeezed(): string[] {
  const problems: string[] = [];
  const wide = document.documentElement.scrollWidth - innerWidth;
  if (wide > 0) problems.push(`the page is ${wide}px too wide`);
  // Of the page behind an open window nothing can be read or pressed.
  const open = [...document.querySelectorAll<HTMLElement>('dialog:modal')].at(-1);
  const all = open
    ? [open, ...open.querySelectorAll<HTMLElement>('*')]
    : [...document.querySelectorAll<HTMLElement>('header, header *, main, main *')];
  // Text for screen readers only takes one pixel, together with everything in it.
  const isDot = (element: Element) => {
    const { width, height } = element.getBoundingClientRect();
    return width <= 1 && height <= 1;
  };
  const unseen = new Set(
    all.filter((element) => getComputedStyle(element).clipPath !== 'none' && isDot(element)),
  );
  const isUnseen = (element: Element | null): boolean =>
    !!element && (unseen.has(element as HTMLElement) || isUnseen(element.parentElement));
  // stage1-look-frame AC-07: a wide table or command scrolls in a frame that the keyboard reaches.
  const isFrame = (element: Element) =>
    element.matches('main [role="group"][tabindex="0"]') &&
    getComputedStyle(element).overflowX === 'auto';
  const isInFrame = (element: Element | null): boolean =>
    !!element && (isFrame(element) || isInFrame(element.parentElement));
  const parts = all.filter(
    (element) => element.checkVisibility() && !isUnseen(element) && !element.closest('svg, option'),
  );
  for (const element of parts) {
    const { left, right } = element.getBoundingClientRect();
    const isLoose = isInFrame(element.parentElement);
    if (!isLoose && (left < -1 || right > innerWidth + 1))
      problems.push(`${element.tagName} leaves the window`);
    if (
      !element.matches('input, select, textarea') &&
      !isLoose &&
      !isFrame(element) &&
      element.scrollWidth > element.clientWidth + 1 &&
      element.clientWidth > 0
    ) {
      problems.push(
        `${element.tagName} "${element.textContent?.slice(0, 30)}" is wider than its place`,
      );
    }
    if (
      /^(?:hidden|clip)$/.test(getComputedStyle(element).overflowY) &&
      element.scrollHeight > element.clientHeight + 1 &&
      element.clientHeight > 0
    ) {
      problems.push(
        `${element.tagName} "${element.textContent?.slice(0, 30)}" is higher than its place`,
      );
    }
  }
  const controls = parts.filter((element) => element.matches('a, button, input, select, textarea'));
  // Whatever lies over a control of the header, it cannot be pressed.
  for (const control of open ? [] : controls) {
    const header = control.closest('header:not(main *)');
    if (!header) continue;
    const { left, right, top, bottom } = control.getBoundingClientRect();
    const [x, y] = [(left + right) / 2, (top + bottom) / 2];
    const place = header.getBoundingClientRect();
    if (y < Math.max(0, place.top) || y > Math.min(innerHeight, place.bottom)) continue;
    const hit = document.elementFromPoint(x, y);
    if (hit && !control.contains(hit))
      problems.push(`"${control.textContent}" is covered by ${hit.tagName}`);
  }
  // Nor can a link in an entry of a list, a button of the page or a choice in a row. The buttons of
  // the map are its own.
  const [scrolledX, scrolledY] = [scrollX, scrollY];
  for (const control of open ? [] : controls) {
    const isButton =
      control.matches('main button, main [data-row] input') && !control.closest('.maplibregl-map');
    if (!isButton && !control.closest('main [data-list] [data-entry]')) continue;
    control.scrollIntoView({ block: 'center' });
    const { left, right, top, bottom } = control.getBoundingClientRect();
    const hit = document.elementFromPoint((left + right) / 2, (top + bottom) / 2);
    // A choice is pressed by its label as well.
    const target = control.closest('[data-row] label') ?? control;
    if (!hit || !target.contains(hit))
      problems.push(`"${target.textContent}" is covered by ${hit?.tagName}`);
  }
  scrollTo(scrolledX, scrolledY);
  // Of a row in a list that scrolls, only the part that is in sight.
  const seen = (element: HTMLElement) => {
    const { left, right, top, bottom } = element.getBoundingClientRect();
    const place = parts.findLast(
      (at) => at !== element && at.contains(element) && getComputedStyle(at).overflowY === 'auto',
    );
    const edge = place?.getBoundingClientRect();
    return {
      left,
      right,
      top: Math.max(top, edge?.top ?? top),
      bottom: Math.min(bottom, edge?.bottom ?? bottom),
    };
  };
  for (const [index, one] of controls.entries()) {
    const a = seen(one);
    for (const other of controls.slice(index + 1)) {
      const b = seen(other);
      const across = Math.min(a.right, b.right) - Math.max(a.left, b.left);
      const down = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      if (across > 1 && down > 1) {
        problems.push(`"${one.textContent}" and "${other.textContent}" overlap`);
      }
    }
  }
  return problems;
}

const SPACING = `
  * { line-height: 1.5 !important; letter-spacing: 0.12em !important; word-spacing: 0.16em !important; }
  p { margin-bottom: 2em !important; }`;

/** R6: what stays when the system replaces the colours. */
function forcedProblems(): string[] {
  const problems: string[] = [];
  const all = (selector: string) =>
    [...document.querySelectorAll<HTMLElement>(selector)].filter(
      (element) => element.checkVisibility() && !element.closest('[data-helper]'),
    );
  if (!matchMedia('(forced-colors: active)').matches) return ['forced colours are not on'];
  const edged =
    'button:not([role="tab"]), a[class*="_button_"], select, textarea, input:not([type="checkbox"], [type="radio"], [type="file"]), [class*="_badge_"]';
  for (const element of all(edged)) {
    const { borderTopWidth, borderTopStyle, borderTopColor, backgroundColor } =
      getComputedStyle(element);
    const isDrawn = borderTopStyle === 'solid' && Number.parseFloat(borderTopWidth) >= 1;
    if (!isDrawn || borderTopColor === backgroundColor) {
      problems.push(`${element.tagName} "${element.textContent}" has no edge`);
    }
  }
  const edge = (element: Element, side: 'top' | 'right') => {
    const style = getComputedStyle(element);
    const isSolid = style.getPropertyValue(`border-${side}-style`) === 'solid';
    return isSolid ? Number.parseFloat(style.getPropertyValue(`border-${side}-width`)) : 0;
  };
  const column = document.querySelector('header:not(main *)');
  const beside = document.querySelector('main')?.getBoundingClientRect();
  if (column && beside && column.getBoundingClientRect().right <= beside.left + 1) {
    if (edge(column, 'right') < 1) problems.push('the column of the menu has no edge');
  }
  const isPhone = innerWidth < 768;
  for (const open of all('dialog[class*="_beside_"]')) {
    // A form fills the screen of a phone, so nothing stands beside it.
    if (isPhone && !open.matches('[class*="_strip_"]')) continue;
    if (edge(open, isPhone ? 'top' : 'right') < 1) problems.push('the window has no edge');
  }
  for (const card of all(
    'main [data-list] > table, dialog [class*="_cards_"] > li, main [class*="_cards_"] > [data-entry], main [class*="_cards_"] > li > article',
  )) {
    if (edge(card, 'top') < 1) problems.push(`"${card.textContent}" is a card without an edge`);
  }
  for (const row of all('main [data-row]').slice(1)) {
    if (edge(row, 'top') < 1) problems.push(`"${row.textContent}" is a row without a line`);
  }
  // Of a row only its cells draw a line, unless the lines of the table are one.
  for (const cell of all('main tr[data-entry] > *')) {
    if (edge(cell, 'top') < 1) problems.push(`"${cell.textContent}" is a row without a line`);
  }
  for (const box of all('main [class*="_box_"]')) {
    if (edge(box, 'top') < 1) problems.push(`"${box.textContent}" is a block without an edge`);
  }
  for (const row of all('[class*="_rows_"] > label')) {
    const isChosen = row.querySelector('input')?.checked;
    if (edge(row, 'top') !== (isChosen ? 2 : 1))
      problems.push(`the edge of "${row.textContent}" does not say whether it is chosen`);
  }
  const weight = (element: Element) => Number(getComputedStyle(element).fontWeight);
  for (const [chosen, group, others] of [
    ['[aria-current="page"]', 'nav, header', 'a'],
    ['[aria-current="true"]', 'nav, ul', 'a'],
    ['[aria-pressed="true"]', 'fieldset', 'button'],
    ['[role="tab"][aria-selected="true"]', '[role="tablist"]', '[role="tab"]'],
  ] as const) {
    for (const element of all(chosen)) {
      const rest = [...(element.closest(group)?.querySelectorAll(others) ?? [])].filter(
        (other) => !other.matches(chosen) && !other.querySelector('[data-icon="pin"]'),
      );
      if (rest.some((other) => weight(other) >= weight(element)))
        problems.push(`"${element.textContent}" does not stand out`);
    }
  }
  // A transparent line gets a colour here, so every tab would look chosen.
  const probe = document.body.appendChild(document.createElement('i'));
  probe.style.color = 'Canvas';
  const canvas = getComputedStyle(probe).color;
  probe.remove();
  for (const tab of all('[role="tab"], [data-tabs] a')) {
    const isLined = getComputedStyle(tab).borderBottomColor !== canvas;
    if (isLined !== tab.matches('[aria-selected="true"], [aria-current="page"]')) {
      problems.push(`the line under "${tab.textContent}" says the opposite`);
    }
  }
  for (const select of all('select')) {
    const arrow = select.parentElement?.querySelector('[data-icon="chevron"]');
    const isSeen =
      arrow && getComputedStyle(arrow).stroke !== getComputedStyle(select).backgroundColor;
    if (!isSeen) problems.push('a list has no arrow');
  }
  const swatches = all('[class*="_swatch_"]').map((it) => getComputedStyle(it).backgroundColor);
  if (new Set(swatches).size !== swatches.length)
    problems.push('the colours of the legend are the same');
  for (const code of all('svg[role="img"]')) {
    const { fill, backgroundColor } = getComputedStyle(code);
    if (fill !== 'rgb(0, 0, 0)' || backgroundColor !== 'rgb(255, 255, 255)')
      problems.push('the QR code is not dark on light');
  }
  return problems;
}

/**
 * The map stays pale in forced colours, and the frame of the focus can be pale too. So a second
 * ring stands beside the frame, and the two differ enough.
 */
function mapFrameProblems(): string[] {
  const light = (colour: string) => {
    const [r = 0, g = 0, b = 0] = (colour.match(/[\d.]+/g) ?? []).map((value) => {
      const part = Number(value) / 255;
      return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const problems: string[] = [];
  for (const button of document.querySelectorAll<HTMLElement>('.maplibregl-ctrl-group button')) {
    button.focus();
    const ring = getComputedStyle(button, '::after');
    const lights = [getComputedStyle(button).outlineColor, ring.borderTopColor].map(light);
    const contrast = (Math.max(...lights) + 0.05) / (Math.min(...lights) + 0.05);
    if (ring.content === 'none' || ring.borderTopWidth !== '3px' || contrast < 3)
      problems.push(`${button.ariaLabel} has no second ring around its frame`);
    button.blur();
  }
  return problems;
}

async function checkHover(page: Page, where: string): Promise<void> {
  const problems: string[] = [];
  const background = (element: Element) => getComputedStyle(element).backgroundColor;
  for (const button of await page.locator('main button').all()) {
    await page.mouse.move(0, 0);
    const before = await button.evaluate(background);
    // The pointer itself, because it also has to reach buttons that do nothing.
    await button.scrollIntoViewIfNeeded();
    const box = await button.boundingBox();
    if (!box) continue;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    const changes = (await button.evaluate(background)) !== before;
    const isIdle = (await button.getAttribute('aria-disabled')) === 'true';
    if (changes === isIdle)
      problems.push(`"${await button.textContent()}" ${changes ? 'changes' : 'does not change'}`);
  }
  await page.mouse.move(0, 0);
  fail(where, problems);
}

/** At both widths of the runner. */
export async function checkLook(page: Page, look: LookParameters, where: string): Promise<void> {
  fail(where, await page.evaluate(sizes));
  if (look.card !== undefined) fail(where, await page.evaluate(cardProblems, look.card));
  if (look.window && !(await page.locator('dialog:modal').count()))
    throw new Error(`Look at ${where}: no window is open`);
  if (look.card || look.header || look.window) await checkFocus(page, where);
  if (look.hover) await checkHover(page, where);
}

/** In the window of this size, with the usual and with larger text spacing. */
async function checkSqueezed(
  page: Page,
  look: LookParameters,
  [width, height]: readonly [number, number],
  locale: string,
) {
  await setSize(page, look, [width, height]);
  const where = `${width} x ${height}`;
  fail(`${where} (${locale})`, await page.evaluate(squeezed));
  const spacing = await page.addStyleTag({ content: SPACING });
  try {
    fail(`${where} with text spacing (${locale})`, await page.evaluate(squeezed));
  } finally {
    await spacing.evaluate((element) => (element as Element).remove());
  }
}

/**
 * The controls, messages and lists of the open window, or of the page without one, with everything
 * that a person has put into them. A video that plays goes on.
 */
function contentOfWindow(isFirst: boolean): string {
  const kept = window as unknown as { keptParts?: Element[]; keptTimes?: number[] };
  const open = document.querySelector('dialog:modal') ?? document.querySelector('main');
  if (!open) return 'neither a window nor a page';
  const parts = [
    open,
    ...open.querySelectorAll(
      'form, textarea, input, video, [class*="_cards_"], [role="alert"], [role="status"]',
    ),
  ];
  const videos = [...open.querySelectorAll('video')].filter((video) => video.played.length > 0);
  if (videos.some((video) => video.paused)) return 'a video has stopped';
  const times = videos.map((video) => video.currentTime);
  if (!isFirst && times.length !== kept.keptTimes?.length) return 'a video starts anew';
  if (!isFirst && times.some((time, index) => time === kept.keptTimes?.[index]))
    return 'a video stands still';
  kept.keptTimes = times;
  if (isFirst) kept.keptParts = parts;
  if (kept.keptParts?.length !== parts.length) return 'other parts';
  if (parts.some((part, index) => part !== kept.keptParts?.[index])) return 'made anew';
  const values = parts.map((part) =>
    part instanceof HTMLInputElement ? String(part.checked) : (part as HTMLTextAreaElement).value,
  );
  return JSON.stringify([values, open.textContent]);
}

/** Where the header has a menu: one set of links and one language switch, and closed on a phone. */
function menuProblems({ menu, wide }: { menu: string; wide: number }): string[] {
  const button = document.querySelector<HTMLElement>(menu);
  if (!button) return [];
  const problems: string[] = [];
  const shown = (selector: string) =>
    [...document.querySelectorAll(selector)].filter((element) => element.checkVisibility()).length;
  const links = shown('header:not(main *) nav');
  if (document.querySelectorAll('header:not(main *) nav').length !== 1)
    problems.push('not one menu');
  if (shown('header:not(main *) fieldset') !== 1) problems.push('not one language switch');
  if (links !== (innerWidth >= wide ? 1 : 0)) problems.push(`${links} menus are shown`);
  if (button.ariaExpanded !== 'false') problems.push('the menu says that it is open');
  return problems;
}

/** The focus over the width at which the menu changes its form. */
export async function checkAcross(page: Page, look: LookParameters): Promise<void> {
  const before = page.viewportSize();
  const entries = () => page.locator('main [data-entry]').count();
  const steps = (look.across ?? []).flatMap(({ focus, from, to, then, on = [] }) => [
    { focus, from, to, then },
    ...on.map((step, index) => ({
      ...{ focus: undefined, from: index === 0 ? to : on[index - 1]!.to, ...step },
    })),
  ]);
  for (const { focus, from, to, then } of steps) {
    if (focus !== undefined) {
      await setSize(page, look, from);
      await page.locator(focus).first().focus();
    }
    const count = await entries();
    await page.setViewportSize({ width: to[0], height: to[1] });
    await page.evaluate(
      () => new Promise((done) => requestAnimationFrame(() => setTimeout(done, 100))),
    );
    const where = `${from.join(' x ')} to ${to.join(' x ')}`;
    const found = await page.evaluate((selector) => {
      const element = document.activeElement;
      const isThere = element !== null && element === document.querySelector(selector);
      return isThere && element.checkVisibility() ? '' : (element?.outerHTML.slice(0, 80) ?? '');
    }, then);
    if (found) fail(where, [`the focus is on ${found}, not on ${then}`]);
    fail(where, await page.evaluate(listProblems, WIDE));
    if ((await entries()) !== count) fail(where, [`${count} entries before, now other ones`]);
    fail(where, await page.evaluate(menuProblems, { menu: MENU, wide: WIDE }));
  }
  if (look.across && before) await page.setViewportSize(before);
}

/** stage1-look-admin-tables AC-01: a real mouse over an entry changes nothing. */
export async function checkStill(page: Page, look: LookParameters): Promise<void> {
  if (!look.still) return;
  const entries = page.locator('main [data-entry]');
  if (!(await entries.count())) fail('the mouse', ['no entries']);
  for (const entry of await entries.all()) {
    const read = () =>
      entry.evaluate((element) => {
        const { backgroundColor, cursor } = getComputedStyle(element);
        return `${backgroundColor} ${cursor}`;
      });
    await page.mouse.move(0, 0);
    const before = await read();
    await entry.hover({ position: { x: 4, y: 4 } });
    const after = await read();
    if (before !== after || after.endsWith('pointer')) fail('the mouse', [`${before}, ${after}`]);
  }
  await page.mouse.move(0, 0);
}

/** How often the story has asked its server. */
const requests = (page: Page) =>
  page.evaluate(() => (window as unknown as { storyRequests?: number }).storyRequests ?? -1);

/** stage1-look-admin-tables AC-06: with real keys, as `checkEscape`. */
export async function checkRounds(page: Page, look: LookParameters): Promise<void> {
  const before = page.viewportSize();
  const settle = () =>
    page.evaluate(() => new Promise((done) => requestAnimationFrame(() => setTimeout(done, 100))));
  const hasFocus = (selector: string) =>
    page
      .locator(selector)
      .first()
      .evaluate((element) => element === document.activeElement && element.checkVisibility());
  const inWindow = () =>
    page.evaluate(() => {
      const open = document.querySelector('dialog:modal');
      const fields = [
        ...(open?.querySelectorAll<HTMLInputElement>('input, textarea, select') ?? []),
      ];
      const { activeElement } = document;
      const at = open?.contains(activeElement) ? activeElement?.outerHTML : 'outside the window';
      return JSON.stringify([fields.map(({ value }) => value), at]);
    });
  for (const [index, round] of (look.rounds ?? []).entries()) {
    const where = `Round ${index + 1}`;
    await setSize(page, look, round.at);
    await page.locator(round.open).focus();
    await page.keyboard.press('Enter');
    if (!round.pending) await page.locator('dialog:modal').waitFor();
    if (round.type) {
      await page.locator('dialog:modal input').first().focus();
      await page.keyboard.type(round.type);
    }
    if (round.refused) {
      await page.locator('dialog:modal').locator(round.refused).focus();
      await page.keyboard.press('Enter');
      await page.locator('dialog:modal [role="alert"]').waitFor();
    }
    await settle();
    const content = round.pending ? '' : await page.evaluate(contentOfWindow, true);
    const typed = await inWindow();
    if (!round.pending && (!content.startsWith('[') || typed.includes('outside the window')))
      fail(where, [`at the start: ${content}, ${typed}`]);
    if (round.type && !typed.includes(round.type)) fail(where, ['nothing is typed']);
    const asked = await requests(page);
    // To show the list it has asked at least once.
    if (asked < 1) fail(where, ['the story does not count its requests']);
    for (const size of round.to) {
      await setSize(page, look, size);
      await settle();
      const at = `${where}, ${size.join(' x ')}`;
      if (round.pending) {
        if (!(await hasFocus(round.pending))) fail(at, [`the focus is not on ${round.pending}`]);
        await page.keyboard.press('Enter');
        await settle();
      } else {
        const now = [await page.evaluate(contentOfWindow, false), await inWindow()];
        if (now[0] !== content || now[1] !== typed) fail(at, [`${now.join(', ')}, not ${typed}`]);
      }
      if ((await requests(page)) !== asked) fail(at, ['something was sent']);
    }
    if (round.leave === 'Escape') await page.keyboard.press('Escape');
    else if (round.pending)
      await page.locator(round.leave).evaluate((element: HTMLElement) => element.click());
    else {
      await page.locator('dialog:modal').locator(round.leave).focus();
      await page.keyboard.press('Enter');
    }
    await page.waitForFunction(() => !document.querySelector('dialog:modal'));
    await settle();
    if (!(await hasFocus(round.then))) {
      const found = await page.evaluate(() => document.activeElement?.outerHTML.slice(0, 120));
      fail(where, [`afterwards the focus is on ${found}, not on ${round.then}`]);
    }
    fail(where, await page.evaluate(listProblems, WIDE));
  }
  if (look.rounds && before) await page.setViewportSize(before);
}

/** The key itself, because a key that a story sends does not close a window. */
export async function checkEscape(page: Page, look: LookParameters): Promise<void> {
  if (!look.escape) return;
  if (!(await page.locator('dialog:modal').count())) fail('Escape', ['no window is open']);
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('dialog:modal'));
  const found = await page.evaluate((menu) => {
    const isOpen = document.querySelector(menu)?.ariaExpanded === 'true';
    const element = document.activeElement;
    const hasFocus = !!element?.closest('header, main') && element.checkVisibility();
    return [...(isOpen ? [] : ['the menu closed too']), ...(hasFocus ? [] : ['the focus is lost'])];
  }, MENU);
  fail('Escape', found);
}

/** Turning a phone, or another size of the window, changes nothing in what has been filled in. */
export async function checkTurns(page: Page, { turns = [] }: LookParameters): Promise<void> {
  const before = page.viewportSize();
  const wanted = turns.length > 0 ? await page.evaluate(contentOfWindow, true) : '';
  if (turns.length > 0 && !wanted.startsWith('[')) fail('the start', [wanted]);
  for (const [width, height] of turns) {
    await page.setViewportSize({ width, height });
    await page.evaluate(
      () => new Promise((done) => requestAnimationFrame(() => setTimeout(done, 100))),
    );
    const found = await page.evaluate(contentOfWindow, false);
    if (found !== wanted) fail(`${width} x ${height}`, [`after turning: ${found}, not ${wanted}`]);
    fail(`${width} x ${height}`, await page.evaluate(menuProblems, { menu: MENU, wide: WIDE }));
  }
  if (turns.length > 0 && before) await page.setViewportSize(before);
}

/** R5 and R6, once for each language. */
export async function checkNarrow(page: Page, look: LookParameters, locale: string): Promise<void> {
  const before = page.viewportSize();
  try {
    if (look.card || look.header || look.window)
      await checkSqueezed(page, look, [320, 800], locale);
    for (const size of look.windows ?? []) await checkSqueezed(page, look, size, locale);
    for (const [width, height] of look.focusAt ?? []) {
      await setSize(page, look, [width, height]);
      await checkFocus(page, `${width} x ${height} (${locale})`);
      // The way back is the same in both languages.
      if (locale === 'uk') await checkFocus(page, `${width} x ${height}, backwards`, true);
    }
    // Safari never replaces the colours of a page.
    if (!look.forced || isSafari(page)) return;
    for (const width of [320, 360, 1280]) {
      await setSize(page, look, [width, 800]);
      for (const colorScheme of ['dark', 'light'] as const) {
        await page.emulateMedia({ forcedColors: 'active', colorScheme });
        const where = `forced colours, ${colorScheme}, ${width}px (${locale})`;
        fail(where, await page.evaluate(forcedProblems));
        fail(where, await page.evaluate(mapFrameProblems));
        if ((look.card || look.header || look.window) && width === 320)
          await checkFocus(page, where);
      }
    }
  } finally {
    await page.emulateMedia({ forcedColors: null, colorScheme: null });
    // The next story starts at the size at which this one started.
    if (before) await page.setViewportSize(before);
  }
}
