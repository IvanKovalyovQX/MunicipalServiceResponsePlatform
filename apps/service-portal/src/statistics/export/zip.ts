/** A ZIP file whose entries are stored as they are. An XLSX file needs no more. */
export interface Entry {
  /** ASCII only. */
  readonly name: string;
  readonly content: string;
}

const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, index) => {
  let value = index;
  for (let bit = 0; bit < 8; bit += 1) value = value & 1 ? (value >>> 1) ^ 0xedb88320 : value >>> 1;
  return value;
});

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = (crc >>> 8) ^ (CRC_TABLE[(crc ^ byte) & 0xff] ?? 0);
  return (crc ^ 0xffffffff) >>> 0;
}

/** Little-endian fields, each with its size in bytes. */
type Field = readonly [size: 2 | 4, value: number];
function record(fields: readonly Field[]): Uint8Array {
  const view = new DataView(new ArrayBuffer(fields.reduce((sum, [size]) => sum + size, 0)));
  let at = 0;
  for (const [size, value] of fields) {
    if (size === 2) view.setUint16(at, value, true);
    else view.setUint32(at, value, true);
    at += size;
  }
  return new Uint8Array(view.buffer);
}

/** 1980-01-01, the first day that the format knows. The file itself says when it was made. */
const DAY = 0x21;
const VERSION = 20;

function join(chunks: readonly Uint8Array[]): Uint8Array<ArrayBuffer> {
  const all = new Uint8Array(sizeOf(chunks));
  let at = 0;
  for (const chunk of chunks) {
    all.set(chunk, at);
    at += chunk.length;
  }
  return all;
}
const sizeOf = (chunks: readonly Uint8Array[]) =>
  chunks.reduce((sum, { length }) => sum + length, 0);

export function zip(entries: readonly Entry[]): Uint8Array<ArrayBuffer> {
  const encoder = new TextEncoder();
  const files: Uint8Array[] = [];
  const directory: Uint8Array[] = [];
  for (const entry of entries) {
    const [name, content] = [encoder.encode(entry.name), encoder.encode(entry.content)];
    // Version, flags, method (0: stored), time, day, checksum, both sizes, name, no extra field.
    const common: Field[] = [
      ...([
        [2, VERSION],
        [2, 0],
        [2, 0],
        [2, 0],
        [2, DAY],
        [4, crc32(content)],
      ] as const),
      ...([
        [4, content.length],
        [4, content.length],
        [2, name.length],
        [2, 0],
      ] as const),
    ];
    // No comment, disk 0, no attributes, then where the file begins.
    const place: Field[] = [
      [2, 0],
      [2, 0],
      [2, 0],
      [4, 0],
      [4, sizeOf(files)],
    ];
    directory.push(record([[4, 0x02014b50], [2, VERSION], ...common, ...place]), name);
    files.push(record([[4, 0x04034b50], ...common]), name, content);
  }
  const end = record([
    ...([
      [4, 0x06054b50],
      [2, 0],
      [2, 0],
      [2, entries.length],
      [2, entries.length],
    ] as const),
    ...([
      [4, sizeOf(directory)],
      [4, sizeOf(files)],
      [2, 0],
    ] as const),
  ]);
  return join([...files, ...directory, end]);
}
