import { readFileSync } from "node:fs";
import path from "node:path";

/**
 * Small recordings for the file tests: a second or two of silence, made for Solvix on this
 * machine (no outside material). `silence-mp42.m4a` is the same M4A with its container naming
 * itself mp42, as many recorders write it.
 */
const FIXTURES = path.resolve(import.meta.dirname, "../fixtures/files");
const read = (name: string): Uint8Array => new Uint8Array(readFileSync(path.join(FIXTURES, name)));

export const AUDIO = {
  mp3: read("silence.mp3"),
  m4a: read("silence.m4a"),
  mp42: read("silence-mp42.m4a"),
} as const;

/**
 * The silent MP3 with an ID3v1 tag naming it (128 bytes at the end, which players skip), so each
 * Test in a test has a recording of its own: No repeats knows an audio file by its content.
 */
export function namedMp3(name: string): Uint8Array {
  const tag = new Uint8Array(128);
  tag.set(new TextEncoder().encode("TAG"), 0);
  tag.set(new TextEncoder().encode(name.slice(0, 30)), 3);
  const bytes = new Uint8Array(AUDIO.mp3.byteLength + tag.byteLength);
  bytes.set(AUDIO.mp3, 0);
  bytes.set(tag, AUDIO.mp3.byteLength);
  return bytes;
}
