import { deflateRawSync } from "node:zlib";

import { crc32 } from "@/lib/zip";

/**
 * Builds zips a careful tool never would (ticket 17): names that climb out of their folder,
 * links, sizes that lie, a bomb that grows far past what it claims, and more files than allowed.
 */

export type HostileEntry = {
  readonly name: string;
  readonly bytes?: Uint8Array | undefined;
  /** Deflate the file (a bomb packs small). */
  readonly deflate?: boolean;
  /** Claim this size in the zip's directory instead of the real one. */
  readonly claimedSize?: number;
  /** Unix mode bits, such as 0o120777 for a link. */
  readonly mode?: number;
  readonly encrypted?: boolean;
};

const EMPTY = new Uint8Array(0);

function header(size: number, fill: (view: DataView) => void): Uint8Array {
  const bytes = new Uint8Array(size);
  fill(new DataView(bytes.buffer));
  return bytes;
}

type Packed = HostileEntry & {
  readonly name8: Uint8Array;
  readonly packed: Uint8Array;
  readonly real: Uint8Array;
  readonly offset: number;
};

function local(entry: Packed): Uint8Array {
  return header(30, (view) => {
    view.setUint32(0, 0x04034b50, true);
    view.setUint16(4, 20, true);
    view.setUint16(6, entry.encrypted === true ? 0x0801 : 0x0800, true);
    view.setUint16(8, entry.deflate === true ? 8 : 0, true);
    view.setUint32(14, crc32(entry.real), true);
    view.setUint32(18, entry.packed.byteLength, true);
    view.setUint32(22, entry.claimedSize ?? entry.real.byteLength, true);
    view.setUint16(26, entry.name8.byteLength, true);
  });
}

function central(entry: Packed): Uint8Array {
  return header(46, (view) => {
    view.setUint32(0, 0x02014b50, true);
    view.setUint16(4, (3 << 8) | 20, true);
    view.setUint16(6, 20, true);
    view.setUint16(8, entry.encrypted === true ? 0x0801 : 0x0800, true);
    view.setUint16(10, entry.deflate === true ? 8 : 0, true);
    view.setUint32(16, crc32(entry.real), true);
    view.setUint32(20, entry.packed.byteLength, true);
    view.setUint32(24, entry.claimedSize ?? entry.real.byteLength, true);
    view.setUint16(28, entry.name8.byteLength, true);
    view.setUint32(38, ((entry.mode ?? 0o100644) << 16) >>> 0, true);
    view.setUint32(42, entry.offset, true);
  });
}

/** Deflated once per buffer: a bomb repeats one large buffer, and deflating it is slow. */
const deflated = new WeakMap<Uint8Array, Uint8Array>();

function deflateOnce(real: Uint8Array): Uint8Array {
  const known = deflated.get(real);
  if (known !== undefined) return known;
  const packed = new Uint8Array(deflateRawSync(real));
  deflated.set(real, packed);
  return packed;
}

/** A zip of these entries, written exactly as they say. */
export function hostileZip(entries: readonly HostileEntry[]): Uint8Array {
  let offset = 0;
  const packed = entries.map((entry): Packed => {
    const real = entry.bytes ?? EMPTY;
    const item = {
      ...entry,
      real,
      name8: new TextEncoder().encode(entry.name),
      packed: entry.deflate === true ? deflateOnce(real) : real,
      offset,
    };
    offset += 30 + item.name8.byteLength + item.packed.byteLength;
    return item;
  });
  const body = packed.flatMap((entry) => [local(entry), entry.name8, entry.packed]);
  const directory = Buffer.concat(packed.flatMap((entry) => [central(entry), entry.name8]));
  const end = header(22, (view) => {
    view.setUint32(0, 0x06054b50, true);
    view.setUint16(8, packed.length, true);
    view.setUint16(10, packed.length, true);
    view.setUint32(12, directory.byteLength, true);
    view.setUint32(16, offset, true);
  });
  return new Uint8Array(Buffer.concat([...body, directory, end]));
}
