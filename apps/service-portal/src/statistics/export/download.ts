/** The formats of ANL-06 with their types. */
export const TYPES = {
  csv: 'text/csv;charset=utf-8',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  pdf: 'application/pdf',
} as const;
export type Format = keyof typeof TYPES;

/** `period` is the ID in the answer, such as `2026-Q1`. */
export const fileNameOf = (period: string, format: Format) => `msrp-statistics-${period}.${format}`;

/** Some browsers read the file only after the click. */
const READ_WITHIN_MS = 1_000;

export function download(name: string, content: Uint8Array<ArrayBuffer>, format: Format): void {
  const href = URL.createObjectURL(new Blob([content], { type: TYPES[format] }));
  const link = Object.assign(document.createElement('a'), { href, download: name });
  link.click();
  setTimeout(() => URL.revokeObjectURL(href), READ_WITHIN_MS);
}
