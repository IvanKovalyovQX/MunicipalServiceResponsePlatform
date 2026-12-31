/** The syntax of a PDF file: numbered objects, their addresses, and strings. */
export type Body = string | { readonly entries: string; readonly bytes: Uint8Array };

export const ref = (id: number) => `${id} 0 R`;

const hexadecimal = (value: number) => value.toString(16).padStart(4, '0').toUpperCase();
/** Two bytes for each number. Nothing in a text can end such a string. */
export const hexOf = (values: readonly number[]) => `<${values.map(hexadecimal).join('')}>`;
/** UTF-16, as a map from glyphs to letters needs it. */
export const unitsOf = (text: string) =>
  Array.from({ length: text.length }, (_, index) => text.charCodeAt(index));
/** A text outside the pages, such as the title. */
export const textOf = (text: string) => hexOf([0xfeff, ...unitsOf(text)]);

/** At most two decimals, without an exponent. */
export const number = (value: number) => String(Math.round(value * 100) / 100);

export interface Objects {
  /** A number for an object that others name before it is written. */
  readonly reserve: () => number;
  readonly set: (id: number, body: Body) => void;
  readonly add: (body: Body) => number;
  readonly fileOf: (root: number, info: number) => Uint8Array<ArrayBuffer>;
}

const encoder = new TextEncoder();
/** Says that the file is not a text, for programs that send files. */
const BINARY = Uint8Array.of(0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a);

export function objects(): Objects {
  const bodies: (Body | undefined)[] = [];
  const reserve = () => bodies.push(undefined);
  const set = (id: number, body: Body) => {
    bodies[id - 1] = body;
  };
  const fileOf = (root: number, info: number) => {
    const pieces: Uint8Array[] = [];
    let length = 0;
    const write = (piece: string | Uint8Array) => {
      const bytes = typeof piece === 'string' ? encoder.encode(piece) : piece;
      pieces.push(bytes);
      length += bytes.length;
    };
    write('%PDF-1.7\n');
    write(BINARY);
    const addresses = bodies.map((body, index) => {
      if (body === undefined) throw new Error('An object was not written');
      const address = length;
      write(`${index + 1} 0 obj\n`);
      if (typeof body === 'string') write(body);
      else {
        write(`<< ${body.entries} /Length ${body.bytes.length} >>\nstream\n`);
        write(body.bytes);
        write('\nendstream');
      }
      write('\nendobj\n');
      return address;
    });
    const start = length;
    const lines = addresses.map((address) => `${String(address).padStart(10, '0')} 00000 n \n`);
    write(`xref\n0 ${bodies.length + 1}\n0000000000 65535 f \n${lines.join('')}`);
    write(`trailer\n<< /Size ${bodies.length + 1} /Root ${ref(root)} /Info ${ref(info)} >>\n`);
    write(`startxref\n${start}\n%%EOF\n`);
    const file = new Uint8Array(length);
    let at = 0;
    for (const piece of pieces) {
      file.set(piece, at);
      at += piece.length;
    }
    return file;
  };
  const add = (body: Body) => {
    const id = reserve();
    set(id, body);
    return id;
  };
  return { reserve, set, add, fileOf };
}
