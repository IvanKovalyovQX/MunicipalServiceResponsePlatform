import { formatTime } from '@msrp/ui/dates';
import type { Locale } from '@msrp/i18n';
import { expect, screen, spyOn, waitFor } from 'storybook/test';
import { answers, requested, type Globals } from '../portal-story-kit.tsx';
import { texts } from '../story-kit.tsx';
import fontAddress from './export/pdf/font/Roboto-Regular-cut.ttf?url';
import { forgetFont } from './export/pdf/load-font.ts';
import { readPdf } from './export/pdf/pdf-reader.ts';
import { partRows, partTable, rowsOf, table, textOf, PATIENCE } from './story-kit.tsx';

/** What the page saves in a story. Nothing reaches the disk. */
interface Saved {
  readonly name: string;
  readonly href: string;
  readonly blob: Blob;
  readonly wasRevoked: boolean;
}
export const saved: Saved[] = [];
export const revoked: string[] = [];
let failures = 0;
/** The next attempts to make a file fail. */
export const breakNext = (times: number) => {
  failures = times;
};

/** How the server answers the request for the font of the PDF. */
type FontAnswer = 'serve' | 'hold' | 'offline' | 'missing' | 'page';
let fontAnswer: FontAnswer = 'serve';
export const answerFont = (next: FontAnswer) => {
  fontAnswer = next;
};
const readReally = globalThis.fetch.bind(globalThis);
const held: (() => void)[] = [];
/** The held requests get the font, in their order. */
export const releaseFont = () => {
  for (const release of held.splice(0)) release();
};
export const fontRequests = () => requested.filter((path) => path.endsWith('.ttf')).length;
function answerWithFont(): Promise<Response> {
  if (fontAnswer === 'offline') return Promise.reject(new TypeError('Failed to fetch'));
  if (fontAnswer === 'missing') return Promise.resolve(new Response('', { status: 404 }));
  if (fontAnswer === 'page') return Promise.resolve(new Response('<!doctype html><p>MSRP</p>'));
  if (fontAnswer === 'serve') return readReally(fontAddress);
  return new Promise((resolve) => {
    held.push(() => resolve(readReally(fontAddress)));
  });
}
const resetFont = () => {
  fontAnswer = 'serve';
  held.length = 0;
  forgetFont();
};

/** Adds the capture of downloads to what a story sets up. */
export const saving = (visit: () => () => void) => () => {
  const restore = visit();
  answers.set('.ttf', answerWithFont);
  resetFont();
  saved.length = 0;
  revoked.length = 0;
  failures = 0;
  const blobs = new Map<string, Blob>();
  const create = URL.createObjectURL.bind(URL);
  const revoke = URL.revokeObjectURL.bind(URL);
  const spies = [
    spyOn(URL, 'createObjectURL').mockImplementation((blob) => {
      if (failures > 0) {
        failures -= 1;
        throw new Error('No memory');
      }
      const href = create(blob);
      if (blob instanceof Blob) blobs.set(href, blob);
      return href;
    }),
    spyOn(URL, 'revokeObjectURL').mockImplementation((href) => {
      revoked.push(href);
      revoke(href);
    }),
    spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      const blob = blobs.get(this.href);
      if (!blob) throw new Error('This link has no file');
      const { download: name, href } = this;
      saved.push({ name, href, blob, wasRevoked: revoked.includes(href) });
    }),
  ];
  return () => {
    for (const spy of spies) spy.mockRestore();
    resetFont();
    restore();
  };
};

const FORMATS = ['Csv', 'Xlsx', 'Pdf'] as const;
type Format = (typeof FORMATS)[number];
const nameOf = (globals: Globals, format: Format) =>
  texts(globals)(`statistics.export.download${format}`);
export const button = (globals: Globals, format: Format) =>
  screen.getByRole('button', { name: nameOf(globals, format) });
export const allButtons = async (globals: Globals) => {
  await screen.findByRole('button', { name: nameOf(globals, 'Csv') }, PATIENCE);
  for (const format of FORMATS) await expect(button(globals, format)).toBeVisible();
};
export const noButtons = async (globals: Globals) => {
  for (const format of FORMATS) {
    await expect(screen.queryByRole('button', { name: nameOf(globals, format) })).toBeNull();
  }
};

/** The bytes are read, because the text of a blob has lost the mark at its beginning. */
export async function textIn(file: Saved | undefined): Promise<string> {
  const bytes = new Uint8Array((await file?.blob.arrayBuffer()) ?? new ArrayBuffer(0));
  return new TextDecoder('utf-8', { ignoreBOM: true }).decode(bytes);
}
export async function csvLines(file: Saved | undefined): Promise<string[]> {
  const text = (await textIn(file)).replaceAll(/[\u00a0\u202f]/g, ' ');
  await expect(text.charCodeAt(0)).toBe(0xfeff);
  return text.slice(1).split('\r\n');
}
export const pdfIn = async (file: Saved | undefined) =>
  readPdf(new Uint8Array((await file?.blob.arrayBuffer()) ?? new ArrayBuffer(0)));
export const expectSaved = (count: number) =>
  waitFor(() => expect(saved).toHaveLength(count), PATIENCE);
export const expectReleased = (file: Saved | undefined) =>
  waitFor(() => expect(revoked).toContain(file?.href), PATIENCE);

/* From the texts of the page to the cells of the file. */
const isAbsent = (text: string) => text.startsWith('—');
const plainNumber = (text: string) =>
  text
    .replace('−', '-')
    .replace('+', '')
    .replace('.', ',')
    .replace(/\s*%.*$| .*$/, '');
/** `33.3% (1 of 3)` has the share and both counts. Without a whole all of them are zero. */
function shareIn(text: string) {
  if (isAbsent(text)) return { share: '', part: '0', whole: '0' };
  const [, share = '', part = '', whole = ''] =
    /^(\d+[.,]\d)% \((\d+) \S+ (\d+)\)$/.exec(text) ?? [];
  return { share: share.replace('.', ','), part, whole };
}
function hoursIn(text: string): string {
  if (isAbsent(text)) return '';
  const days = Number(/(\d+) (?:d|дн)/.exec(text)?.[1] ?? 0);
  const hours = Number(/(\d+) (?:h|год)/.exec(text)?.[1] ?? 0);
  return `${text.startsWith('−') ? '-' : ''}${days * 24 + hours}`;
}
type Values = readonly string[];
const cellsOf = ([submitted = '', resolved = '', ...rest]: Values) => {
  const [rejected = '', average = '', onTime = '', reopened = ''] = rest;
  const [no, yes, again] = [shareIn(rejected), shareIn(onTime), shareIn(reopened)];
  return [
    ...[submitted, resolved, no.part, no.share, hoursIn(average)],
    ...[yes.part, yes.share, again.part, again.share],
  ];
};
const overdueIn = (text: string) => {
  const { share, part, whole } = shareIn(text);
  return [whole, part, share];
};

/** The lines of the table in the file that the page shows at this moment. */
export async function shownRows(
  globals: Globals,
  parts: readonly ('statistics.byDistrict' | 'statistics.byDepartment')[],
): Promise<string[]> {
  const t = texts(globals);
  const rows = rowsOf(await table(globals));
  const column = (index: number) => rows.map((row) => row[index] ?? '');
  const [now, before] = [cellsOf(column(1)), cellsOf(column(2))];
  const [submitted = '', resolved = '', rejected = '', average = '', onTime = '', reopened = ''] =
    column(3);
  // The page shows no difference of these counts, but both counts.
  const counts = [2, 5, 7].map((index) => String(Number(now[index]) - Number(before[index])));
  const share = (text: string) => (isAbsent(text) ? '' : plainNumber(text));
  const difference = [
    ...[plainNumber(submitted), plainNumber(resolved), counts[0], share(rejected)],
    ...[hoursIn(average), counts[1], share(onTime), counts[2], share(reopened)],
  ];
  const heading = screen.getByRole('heading', { name: t('statistics.name.overdue') });
  const overdue = overdueIn(textOf(heading.nextElementSibling));
  const lines = [
    [t('statistics.figures'), t('statistics.current'), ...now, ...overdue],
    [t('statistics.figures'), t('statistics.previous'), ...before, '', '', ''],
    [t('statistics.figures'), t('statistics.difference'), ...difference, '', '', ''],
  ];
  for (const name of parts) {
    for (const [part = '', ...values] of partRows(await partTable(globals, name))) {
      lines.push([t(name), part, ...cellsOf(values), ...overdueIn(values.at(-1) ?? '')]);
    }
  }
  return lines.map((cells) => cells.join(';'));
}

/** The moment of the press as the file writes it. A minute can end meanwhile. */
export const createdLines = (globals: Globals, times: readonly Date[]) =>
  times.map((time) =>
    texts(globals)('statistics.export.createdAt', {
      time: formatTime(time, 'Europe/Kyiv', globals.locale as Locale),
    }).replaceAll(/[\u00a0\u202f]/g, ' '),
  );
