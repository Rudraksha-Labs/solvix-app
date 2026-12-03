import { crc32 } from "./crc32";

/**
 * Writes a zip of files kept as they are (no compression): the page packs the files of one Test
 * folder chosen together before sending them (ticket 17), and the format page offers the example
 * folders as zips. Safe in the browser. Names are written as given, in UTF-8.
 */

export type ZipFile = { readonly name: string; readonly bytes: Uint8Array };

const LOCAL = 0x04034b50;
const CENTRAL = 0x02014b50;
const END = 0x06054b50;
const UTF8_NAMES = 0x0800;
/** 1 January 2026, 00:00, in the zip's DOS date and time. */
const DOS_DATE = ((2026 - 1980) << 9) | (1 << 5) | 1;

type Placed = ZipFile & {
  readonly name8: Uint8Array;
  readonly crc: number;
  readonly offset: number;
};

function header(size: number, fill: (view: DataView) => void): Uint8Array {
  const bytes = new Uint8Array(size);
  fill(new DataView(bytes.buffer));
  return bytes;
}

function localHeader(file: Placed): Uint8Array {
  return header(30, (view) => {
    view.setUint32(0, LOCAL, true);
    view.setUint16(4, 20, true);
    view.setUint16(6, UTF8_NAMES, true);
    view.setUint16(12, DOS_DATE, true);
    view.setUint32(14, file.crc, true);
    view.setUint32(18, file.bytes.byteLength, true);
    view.setUint32(22, file.bytes.byteLength, true);
    view.setUint16(26, file.name8.byteLength, true);
  });
}

function centralHeader(file: Placed): Uint8Array {
  return header(46, (view) => {
    view.setUint32(0, CENTRAL, true);
    view.setUint16(4, 20, true);
    view.setUint16(6, 20, true);
    view.setUint16(8, UTF8_NAMES, true);
    view.setUint16(14, DOS_DATE, true);
    view.setUint32(16, file.crc, true);
    view.setUint32(20, file.bytes.byteLength, true);
    view.setUint32(24, file.bytes.byteLength, true);
    view.setUint16(28, file.name8.byteLength, true);
    view.setUint32(42, file.offset, true);
  });
}

function endRecord(count: number, size: number, offset: number): Uint8Array {
  return header(22, (view) => {
    view.setUint32(0, END, true);
    view.setUint16(8, count, true);
    view.setUint16(10, count, true);
    view.setUint32(12, size, true);
    view.setUint32(16, offset, true);
  });
}

function join(parts: readonly Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((total, part) => total + part.byteLength, 0));
  parts.reduce((at, part) => {
    out.set(part, at);
    return at + part.byteLength;
  }, 0);
  return out;
}

/** The files as one zip. */
export function zipFiles(files: readonly ZipFile[]): Uint8Array {
  const encoder = new TextEncoder();
  let offset = 0;
  const placed = files.map((file): Placed => {
    const name8 = encoder.encode(file.name);
    const item = { ...file, name8, crc: crc32(file.bytes), offset };
    offset += 30 + name8.byteLength + file.bytes.byteLength;
    return item;
  });
  const local = placed.flatMap((file) => [localHeader(file), file.name8, file.bytes]);
  const central = join(placed.flatMap((file) => [centralHeader(file), file.name8]));
  return join([...local, central, endRecord(placed.length, central.byteLength, offset)]);
}
