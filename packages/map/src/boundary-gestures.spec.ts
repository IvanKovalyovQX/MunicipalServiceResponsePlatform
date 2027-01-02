import type { Position } from '@msrp/contracts';
import { beforeEach, expect, test, vi } from 'vitest';
import { watchGestures, type GestureTarget } from './boundary-gestures.ts';

type Listener = (event: object) => void;
const chosen: Position = [10, 10];
const other: Position = [50, 50];

/** A map of 100 by 100 pixels where a pixel is a degree. */
function setUp(more: Partial<Pick<GestureTarget, 'armed'>> = {}) {
  const listeners = new Map<string, Set<Listener>>();
  let zoom = 15;
  const map = {
    on: (type: string, listener: Listener) => {
      listeners.set(type, (listeners.get(type) ?? new Set()).add(listener));
    },
    off: (type: string, listener: Listener) => listeners.get(type)?.delete(listener),
    project: ([x, y]: Position) => ({ x, y }),
    unproject: ([x, y]: Position) => ({ wrap: () => ({ lng: x, lat: y }) }),
    getZoom: () => zoom,
    getContainer: () => ({ clientWidth: 100, clientHeight: 100 }),
  } as unknown as Parameters<typeof watchGestures>[0];
  const [onChoose, onMove] = [vi.fn(), vi.fn()];
  const target = {
    ...{ points: [chosen, other], chosen, armed: false, ...more },
    ...{ onChoose, onMove },
  };
  let isOpen = true;
  const show = vi.fn();
  const onPage = new Map<string, Listener>();
  const page = {
    addEventListener: (type: string, listener: Listener) => onPage.set(type, listener),
    removeEventListener: (type: string) => onPage.delete(type),
  } as unknown as Parameters<typeof watchGestures>[3];
  const stop = watchGestures(map, () => (isOpen ? target : null), show, page);
  const say = (type: string, x = 0, y = 0, fingers = 1) => {
    const preventDefault = vi.fn();
    const touches = type.startsWith('touch') ? { points: Array(fingers).fill({ x, y }) } : {};
    for (const listener of listeners.get(type) ?? []) {
      listener({ point: { x, y }, preventDefault, ...touches });
    }
    return preventDefault.mock.calls.length > 0;
  };
  const outside = (type: string, event: object = {}) => onPage.get(type)?.(event);
  /** The focus goes to something in a window, or to something else. */
  const focus = (isInWindow: boolean) =>
    outside('focusin', { target: { closest: () => (isInWindow ? {} : null) } });
  const left = () => [...listeners.values()].reduce((sum, { size }) => sum + size, onPage.size);
  return {
    ...{ ...target, show, say, outside, focus, stop, left },
    zoomTo: (next: number) => (zoom = next),
    lock: () => (isOpen = false),
    /** With the keyboard, while the other hand holds the point. */
    choose: (next: Position) => (target.chosen = next),
  };
}
let map: ReturnType<typeof setUp>;
beforeEach(() => {
  map = setUp();
});

test.each([
  ['mouse', ['mousedown', 'mousemove', 'mouseup'], 12],
  ['touch', ['touchstart', 'touchmove', 'touchend'], 22],
] as const)(
  'stage3-boundary-move AC-03(b) (the rules) ADM-02 D-05 G-8: by %s the chosen point is dragged and reported once, where it is let go',
  (_by, [down, moving, up], reach) => {
    expect(map.say(down, 10 + reach, 10)).toBe(true);
    for (let x = 20; x <= 40; x += 1) map.say(moving, x, 30);
    expect(map.show).toHaveBeenLastCalledWith([40, 30]);
    expect(map.onMove).not.toHaveBeenCalled();
    map.say(up, 41, 31);
    expect(map.onMove.mock.calls).toEqual([[[41, 31]]]);
    expect(map.show).toHaveBeenLastCalledWith(null);
    map.say(moving, 60, 60);
    map.say(up, 60, 60);
    expect(map.onMove).toHaveBeenCalledTimes(1);
    // A little farther away the map itself is moved.
    expect(map.say(down, 11 + reach, 10)).toBe(false);
  },
);

test('stage3-boundary-move AC-03(c) (the rules) ADM-02 G-8: another point, another place or a still hand moves nothing', () => {
  for (const [x, y] of [
    [50, 50],
    [80, 20],
  ] as const) {
    expect(map.say('mousedown', x, y)).toBe(false);
    map.say('mousemove', 30, 30);
    map.say('mouseup', 30, 30);
  }
  expect(map.show).not.toHaveBeenCalled();
  map.say('mousedown', 10, 10);
  map.say('mouseup', 11, 11);
  expect(map.onMove).not.toHaveBeenCalled();

  map.say('click', 53, 50);
  expect(map.onChoose.mock.calls).toEqual([[other]]);
  map.say('click', 80, 20);
  expect(map.onChoose).toHaveBeenCalledTimes(1);
  expect(map.onMove).not.toHaveBeenCalled();
});

test('stage3-boundary-move AC-03(a) (the rules) ADM-02 D-05: a click gives the point its place only while that is waited for', () => {
  map.say('click', 70, 30);
  expect(map.onMove).not.toHaveBeenCalled();
  const armed = setUp({ armed: true });
  // Also on the point itself, which cannot be dragged now, and on another point.
  expect(armed.say('mousedown', 10, 10)).toBe(false);
  armed.say('click', 50, 50);
  expect(armed.onMove.mock.calls).toEqual([[other]]);
  expect(armed.onChoose).not.toHaveBeenCalled();
});

test.each([
  ['Escape', () => map.outside('keydown', { key: 'Escape' })],
  ['a cancelled pointer', () => map.outside('pointercancel')],
  ['a cancelled touch', () => map.say('touchcancel')],
  ['a second finger', () => map.say('touchstart', 10, 10, 2)],
  ['a release beside the map', () => map.outside('mouseup')],
  ['a release past its edge', () => map.say('touchend', 101, 50)],
  ['work that is locked', () => (map.lock(), map.say('mousemove', 31, 31))],
])(
  'stage3-boundary-move AC-03(d) (the rules) ADM-02 G-8: a drag that %s cuts short moves nothing',
  (_what, cut) => {
    map.say('mousedown', 10, 10);
    map.say('mousemove', 30, 30);
    expect(map.show).toHaveBeenLastCalledWith([30, 30]);
    cut();
    expect(map.show).toHaveBeenLastCalledWith(null);
    map.say('mousemove', 40, 40);
    map.say('mouseup', 40, 40);
    expect(map.onMove).not.toHaveBeenCalled();
    expect(map.show).toHaveBeenLastCalledWith(null);
  },
);

test('stage3-boundary-move AC-03(d) (the rules) ADM-02 G-8: a window that opens ends a drag, and another focus or key does not', () => {
  for (const isInWindow of [false, true]) {
    map = setUp();
    map.say('mousedown', 10, 10);
    map.outside('keydown', { key: 'Shift' });
    map.focus(isInWindow);
    map.say('mousemove', 30, 30);
    map.say('mouseup', 40, 40);
    expect(map.onMove).toHaveBeenCalledTimes(isInWindow ? 0 : 1);
  }
});

test('stage3-boundary-move AC-01 AC-03 (the rules) ADM-02: points that are not drawn cannot be picked, and nothing is heard after the end', () => {
  map.zoomTo(13.9);
  expect(map.say('mousedown', 10, 10)).toBe(false);
  map.say('click', 50, 50);
  expect(map.onChoose).not.toHaveBeenCalled();
  expect(map.left()).toBeGreaterThan(0);
  map.stop();
  expect(map.left()).toBe(0);
});

test('stage3-boundary-points AC-04 (the rules) ADM-02 G-7: a drag moves nothing when another point was chosen meanwhile', () => {
  for (const isSeen of [true, false]) {
    map = setUp();
    expect(map.say('mousedown', 10, 10)).toBe(true);
    map.say('mousemove', 30, 30);
    expect(map.show).toHaveBeenLastCalledWith([30, 30]);
    map.choose(other);
    if (isSeen) map.say('mousemove', 31, 31);
    map.say('mouseup', 40, 40);
    expect(map.show).toHaveBeenLastCalledWith(null);
    expect(map.onMove).not.toHaveBeenCalled();
  }
});
