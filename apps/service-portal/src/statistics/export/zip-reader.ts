import { crc32 } from 'node:zlib';

/** For the tests: reads a ZIP file by its directory and refuses what does not agree. */
export interface ReadEntry {
  readonly name: string;
  readonly bytes: Uint8Array;
}

function check(isRight: boolean, what: string): void {
  if (!isRight) throw new Error(`The ZIP file is wrong: ${what}`);
}

export function readZip(file: Uint8Array): ReadEntry[] {
  const view = new DataView(file.buffer, file.byteOffset, file.byteLength);
  const two = (at: number) => view.getUint16(at, true);
  const four = (at: number) => view.getUint32(at, true);
  const nameAt = (at: number, length: number) =>
    new TextDecoder().decode(file.subarray(at, at + length));

  const end = file.length - 22;
  check(four(end) === 0x06054b50, 'end record');
  const [count, size, start] = [two(end + 10), four(end + 12), four(end + 16)];
  check(two(end + 8) === count && start + size === end, 'place of the directory');

  const entries: ReadEntry[] = [];
  let at = start;
  let next = 0;
  for (let index = 0; index < count; index += 1) {
    check(four(at) === 0x02014b50, 'directory entry');
    const [method, day, sum] = [two(at + 10), two(at + 14), four(at + 16)];
    const [packed, length, nameLength] = [four(at + 20), four(at + 24), two(at + 28)];
    const local = four(at + 42);
    const name = nameAt(at + 46, nameLength);
    check(method === 0 && packed === length, `${name} is stored`);
    check(day === 0x21, `${name} is of 1980-01-01`);
    check(local === next && four(local) === 0x04034b50, `${name} begins at its offset`);
    // From the method to the length of the name, both headers say the same.
    for (let field = 0; field < 20; field += 1) {
      check(file[local + 8 + field] === file[at + 10 + field], `${name} has equal headers`);
    }
    check(nameAt(local + 30, nameLength) === name, `${name} has one name`);
    const content = local + 30 + nameLength + two(local + 28);
    const bytes = file.subarray(content, content + length);
    check(crc32(bytes) === sum, `${name} has its checksum`);
    entries.push({ name, bytes });
    next = content + length;
    at += 46 + nameLength;
  }
  check(at === end && next === start, 'nothing between the parts');
  return entries;
}
