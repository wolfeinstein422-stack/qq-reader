// Makes a zip file (an e-book is one) without an add-on. Each file is squeezed
// with the phone's own compression when it has it.
const TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

export function crc32(b: Uint8Array): number {
  let c = 0xffffffff;
  for (const x of b) c = TABLE[(c ^ x) & 255]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

async function squeeze(b: Uint8Array<ArrayBuffer>): Promise<Uint8Array | null> {
  try {
    const s = new Blob([b]).stream().pipeThrough(new CompressionStream('deflate-raw'));
    return new Uint8Array(await new Response(s).arrayBuffer());
  } catch {
    return null; // not on this phone: stored as it is
  }
}

export interface ZipFile {
  name: string;
  text: string;
  /** Kept as it is (an e-book's first file must be). */
  plain?: boolean;
}

export async function zip(files: ZipFile[]): Promise<Uint8Array> {
  const parts: Uint8Array[] = [];
  const index: Uint8Array[] = [];
  let at = 0;
  const enc = new TextEncoder();
  const fields = (...f: [number, 2 | 4][]) => {
    const b = new Uint8Array(f.reduce((n, x) => n + x[1], 0));
    const v = new DataView(b.buffer);
    let i = 0;
    for (const [x, size] of f) {
      if (size === 2) v.setUint16(i, x, true);
      else v.setUint32(i, x, true);
      i += size;
    }
    return b;
  };
  const UTF8 = 0x800;
  const DATE = 0x21; // 1 Jan 1980
  for (const f of files) {
    const name = enc.encode(f.name);
    const raw = enc.encode(f.text);
    const small = f.plain ? null : await squeeze(raw);
    const data = small && small.length < raw.length ? small : raw;
    const how = data === raw ? 0 : 8;
    const common: [number, 2 | 4][] = [[20, 2], [UTF8, 2], [how, 2], [0, 2], [DATE, 2], [crc32(raw), 4], [data.length, 4], [raw.length, 4], [name.length, 2], [0, 2]];
    parts.push(fields([0x04034b50, 4], ...common), name, data);
    index.push(fields([0x02014b50, 4], [20, 2], ...common, [0, 2], [0, 2], [0, 2], [0, 4], [at, 4]), name);
    at += 30 + name.length + data.length;
  }
  const size = index.reduce((n, b) => n + b.length, 0);
  const all = [...parts, ...index, fields([0x06054b50, 4], [0, 2], [0, 2], [files.length, 2], [files.length, 2], [size, 4], [at, 4], [0, 2])];
  const out = new Uint8Array(all.reduce((n, b) => n + b.length, 0));
  let i = 0;
  for (const b of all) {
    out.set(b, i);
    i += b.length;
  }
  return out;
}
