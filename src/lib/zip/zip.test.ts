import { hostileZip } from "@tests/support/hostile-zip";

import { crc32, zipFiles } from "./index";
import { entryPieces, listZip, unsafeName, ZipEntryError, type ZipEntry } from "./server";

/** Ticket 17: zips read in memory, refused whole for unsafe names and links, read as streams. */

const LIMITS = { maxFiles: 300, maxUnpacked: 500_000_000 };
const text = (value: string): Uint8Array => new TextEncoder().encode(value);

async function readAll(bytes: Uint8Array, entry: ZipEntry): Promise<string> {
  const pieces: Uint8Array[] = [];
  for await (const piece of entryPieces(bytes, entry)) pieces.push(piece);
  return Buffer.concat(pieces).toString("utf8");
}

function listed(bytes: Uint8Array): readonly ZipEntry[] {
  const listing = listZip(bytes, LIMITS);
  if (!listing.ok) throw new Error(listing.reason);
  return listing.entries;
}

describe("writing and reading a zip", () => {
  it("reads back what it wrote, names and bytes", async () => {
    const zip = zipFiles([
      { name: "a/test.json", bytes: text('{"a":1}') },
      { name: "a/chart.png", bytes: text("png") },
    ]);
    const entries = listed(zip);
    expect(entries.map((entry) => entry.name)).toEqual(["a/test.json", "a/chart.png"]);
    const [first] = entries;
    if (first === undefined) throw new Error("no entry");
    expect(await readAll(zip, first)).toBe('{"a":1}');
  });

  it("computes the standard CRC-32", () => {
    expect(crc32(text("123456789"))).toBe(0xcbf43926);
  });

  it("unpacks deflated files", async () => {
    const zip = hostileZip([
      { name: "t/test.json", bytes: text("hello ".repeat(100)), deflate: true },
    ]);
    const [entry] = listed(zip);
    if (entry === undefined) throw new Error("no entry");
    expect(await readAll(zip, entry)).toBe("hello ".repeat(100));
  });

  it("skips folders in the list", () => {
    const zip = hostileZip([{ name: "t/" }, { name: "t/test.json", bytes: text("{}") }]);
    expect(listed(zip).map((entry) => entry.name)).toEqual(["t/test.json"]);
  });
});

describe("refusing a whole zip (README section 3)", () => {
  it.each([
    ["../escape.png", "unsafe_path"],
    ["t/../../escape.png", "unsafe_path"],
    ["/etc/passwd", "unsafe_path"],
    ["C:/windows/x.png", "unsafe_path"],
    ["t\\..\\x.png", "unsafe_path"],
  ])("refuses %s as %s", (name, reason) => {
    const zip = hostileZip([{ name: "t/test.json", bytes: text("{}") }, { name }]);
    expect(listZip(zip, LIMITS)).toEqual({ ok: false, reason, name });
  });

  it("refuses a link", () => {
    const zip = hostileZip([{ name: "t/chart.png", bytes: text("/etc/passwd"), mode: 0o120777 }]);
    expect(listZip(zip, LIMITS)).toEqual({ ok: false, reason: "link", name: "t/chart.png" });
  });

  it("refuses more files than allowed, before reading any", () => {
    const zip = hostileZip(
      Array.from({ length: 4 }, (_, index) => ({ name: `t/${String(index)}.png` })),
    );
    expect(listZip(zip, { ...LIMITS, maxFiles: 3 })).toEqual({
      ok: false,
      reason: "too_many_files",
      count: 4,
    });
  });

  it("refuses a zip that says it unpacks past the limit", () => {
    const zip = hostileZip([
      { name: "t/a.mp3", claimedSize: 400 },
      { name: "t/b.mp3", claimedSize: 200 },
    ]);
    expect(listZip(zip, { ...LIMITS, maxUnpacked: 500 })).toEqual({
      ok: false,
      reason: "too_large_unpacked",
    });
  });

  it.each([
    ["nothing", new Uint8Array(0)],
    ["text", text("this is not a zip")],
    ["a cut zip", zipFiles([{ name: "a", bytes: text("b") }]).subarray(0, 40)],
  ])("refuses %s as unreadable", (_name, bytes) => {
    expect(listZip(bytes, LIMITS)).toEqual({ ok: false, reason: "unreadable" });
  });

  it("names unsafe names the way the checker does", () => {
    expect(unsafeName("folder/file.png")).toBe(false);
    expect(unsafeName("..hidden/file.png")).toBe(false);
    expect(unsafeName("a/../b")).toBe(true);
  });
});

describe("reading an entry as a stream", () => {
  it("stops unpacking a bomb when the reader stops, whatever it claims", async () => {
    const huge = new Uint8Array(20 * 1024 * 1024);
    const zip = hostileZip([{ name: "t/bomb.png", bytes: huge, deflate: true, claimedSize: 10 }]);
    expect(zip.byteLength).toBeLessThan(100_000);
    const [entry] = listed(zip);
    if (entry === undefined) throw new Error("no entry");
    let seen = 0;
    for await (const piece of entryPieces(zip, entry)) {
      seen += piece.byteLength;
      if (seen > 1024 * 1024) break;
    }
    expect(seen).toBeLessThan(2 * 1024 * 1024);
  });

  it("refuses an encrypted entry and an unknown packing", () => {
    const zip = hostileZip([{ name: "t/a.png", bytes: text("x"), encrypted: true }]);
    const [entry] = listed(zip);
    if (entry === undefined) throw new Error("no entry");
    expect(() => entryPieces(zip, entry)).toThrow(ZipEntryError);
    expect(() => entryPieces(zip, { ...entry, encrypted: false, method: 12 })).toThrow(
      ZipEntryError,
    );
  });

  it("fails on damaged packed data", async () => {
    const zip = hostileZip([{ name: "t/a.png", bytes: text("x".repeat(500)), deflate: true }]);
    const [entry] = listed(zip);
    if (entry === undefined) throw new Error("no entry");
    const damaged = new Uint8Array(zip);
    damaged.fill(0xff, 40, 50);
    await expect(readAll(damaged, entry)).rejects.toThrow();
  });
});
