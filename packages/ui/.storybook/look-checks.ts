import type { Page } from 'playwright';

/** What a story asks for in its `parameters` (stage1-look-base, test plan R1 to R6). */
export interface LookParameters {
  /** The page stands in the card of the pages before sign-in, or must not. */
  readonly card?: boolean;
  /** The header is a part of what is checked: focus, narrow window. */
  readonly header?: boolean;
  /** Forced colours are checked. */
  readonly forced?: boolean;
  /** Every button changes under the pointer, unless it does nothing. */
  readonly hover?: boolean;
  /** More sizes at which nothing may be cut off or covered, also with larger text spacing. */
  readonly windows?: readonly (readonly [width: number, height: number])[];
  /** More sizes for the walk with the Tab key. */
  readonly focusAt?: readonly (readonly [width: number, height: number])[];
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
  /** The list that scrolls, which stands for its content when the focus enters or leaves it. */
  readonly list?: { readonly id: string; readonly box: Box };
}

/** The element with the focus: its place on the page, and whether its frame is whole. */
function focusStop(seen: number): Stop | 'same' | undefined {
  const element = document.activeElement;
  if (!element || element === document.body) return undefined;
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
  // In a text of several lines the browser brings the line with the cursor into sight (N-5, 10b-2).
  const isLow = frame.bottom - frame.top <= innerHeight && !element.matches('textarea');
  if (isLow && (frame.top < 0 || frame.bottom > innerHeight))
    problems.push('its frame is not wholly in the window');
  for (let at = element.parentElement; at && at !== document.body; at = at.parentElement) {
    if (getComputedStyle(at).overflowX === 'visible') continue;
    const { left, right, top, bottom } = at.getBoundingClientRect();
    if (frame.left < left || frame.right > right || frame.top < top || frame.bottom > bottom) {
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
    const hit = document.elementFromPoint(left, top);
    if (!hit || isRaised || hit.contains(element) || element.contains(hit)) continue;
    const isPainted = !/^(?:transparent|rgba\(.*, 0\))$/.test(
      getComputedStyle(hit).backgroundColor,
    );
    if (isPainted) problems.push(`${hit.tagName} covers its frame`);
  }
  const scroller = [...document.querySelectorAll('main *')].findLast(
    (at) =>
      at.contains(element) &&
      at.scrollHeight > at.clientHeight &&
      getComputedStyle(at).overflowY === 'auto',
  );
  const onPage = ({ left, right, top, bottom }: DOMRect, down: number) => ({
    left,
    right,
    top: top + down,
    bottom: bottom + down,
  });
  if (scroller && !scroller.id) scroller.id = `list-${seen}`;
  return {
    name: `${element.tagName} "${(element.textContent || element.getAttribute('name') || '').slice(0, 30)}"`,
    problems,
    box: onPage(box, scrollY + (scroller?.scrollTop ?? 0)),
    list: scroller && { id: scroller.id, box: onPage(scroller.getBoundingClientRect(), scrollY) },
  };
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
    // Behind an open window nothing takes the focus.
    const open = document.querySelector('dialog:modal');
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

/** R4: with the Tab key through the page. */
async function checkFocus(page: Page, where: string): Promise<void> {
  await page.evaluate(() => {
    (document.activeElement as HTMLElement | null)?.blur();
    // Tab starts from the top, wherever the story has left the focus.
    const start = document.createElement('span');
    start.tabIndex = -1;
    start.id = 'tab-start';
    document.body.prepend(start);
    start.focus();
  });
  // Safari goes to links only with Option, unless its settings say otherwise.
  const key = isSafari(page) ? 'Alt+Tab' : 'Tab';
  const stops: Stop[] = [];
  for (let count = 0; ; count += 1) {
    if (count === MOST_STOPS) throw new Error(`Look at ${where}: the focus never leaves`);
    await page.keyboard.press(key);
    const stop = await page.evaluate(focusStop, count);
    if (!stop) break;
    if (stop !== 'same') stops.push(stop);
  }
  const missed = await page.evaluate(missedStops);
  await page.evaluate(() => {
    document.querySelector('#tab-start')?.remove();
    delete document.body.dataset.lastStop;
    document
      .querySelectorAll('[data-stop]')
      .forEach((element) => element.removeAttribute('data-stop'));
    (document.activeElement as HTMLElement | null)?.blur();
    scrollTo(0, 0);
  });
  if (stops.length === 0) throw new Error(`Look at ${where}: nothing takes the focus`);
  fail(where, missed);
  fail(
    where,
    stops.flatMap(({ name, problems }) => problems.map((problem) => `${name} ${problem}`)),
  );
  const jumps = stops.slice(1).filter((stop, index) => {
    const last = stops[index]!;
    const isSameList = stop.list?.id === last.list?.id;
    const box = isSameList ? stop.box : (stop.list?.box ?? stop.box);
    const before = isSameList ? last.box : (last.list?.box ?? last.box);
    const isBelow = box.top >= before.bottom - 2;
    const isBeside = box.left >= before.right - 2 && box.bottom > before.top;
    return !isBelow && !isBeside;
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
  const parts = [...document.querySelectorAll<HTMLElement>('header *, main, main *')].filter(
    (element) =>
      element.checkVisibility() &&
      getComputedStyle(element).clipPath === 'none' &&
      !element.closest('svg, option'),
  );
  for (const element of parts) {
    const { left, right } = element.getBoundingClientRect();
    if (left < -1 || right > innerWidth + 1) problems.push(`${element.tagName} leaves the window`);
    if (
      !element.matches('input, select, textarea') &&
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
  for (const tab of all('[role="tab"]')) {
    const isLined = getComputedStyle(tab).borderBottomColor !== canvas;
    if (isLined !== (tab.ariaSelected === 'true')) {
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
  if (look.card || look.header) await checkFocus(page, where);
  if (look.hover) await checkHover(page, where);
}

/** In the window of this size, with the usual and with larger text spacing. */
async function checkSqueezed(
  page: Page,
  [width, height]: readonly [number, number],
  locale: string,
) {
  await page.setViewportSize({ width, height });
  const where = `${width} x ${height}`;
  fail(`${where} (${locale})`, await page.evaluate(squeezed));
  const spacing = await page.addStyleTag({ content: SPACING });
  try {
    fail(`${where} with text spacing (${locale})`, await page.evaluate(squeezed));
  } finally {
    await spacing.evaluate((element) => (element as Element).remove());
  }
}

/** R5 and R6, once for each language. */
export async function checkNarrow(page: Page, look: LookParameters, locale: string): Promise<void> {
  const before = page.viewportSize();
  try {
    if (look.card || look.header) await checkSqueezed(page, [320, 800], locale);
    for (const size of look.windows ?? []) await checkSqueezed(page, size, locale);
    for (const [width, height] of look.focusAt ?? []) {
      await page.setViewportSize({ width, height });
      await checkFocus(page, `${width} x ${height} (${locale})`);
    }
    // Safari never replaces the colours of a page.
    if (!look.forced || isSafari(page)) return;
    for (const width of [320, 360, 1280]) {
      await page.setViewportSize({ width, height: 800 });
      for (const colorScheme of ['dark', 'light'] as const) {
        await page.emulateMedia({ forcedColors: 'active', colorScheme });
        const where = `forced colours, ${colorScheme}, ${width}px (${locale})`;
        fail(where, await page.evaluate(forcedProblems));
        fail(where, await page.evaluate(mapFrameProblems));
        if ((look.card || look.header) && width === 320) await checkFocus(page, where);
      }
    }
  } finally {
    await page.emulateMedia({ forcedColors: null, colorScheme: null });
    // The next story starts at the size at which this one started.
    if (before) await page.setViewportSize(before);
  }
}
