import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";

const SILENCE = readFileSync(path.resolve(import.meta.dirname, "../../fixtures/files/silence.mp3"));

/**
 * The silent fixture, its frames `times` over (about 1.9 seconds each; it has no length tag to
 * change), then an ID3v1 tag (128 bytes that players skip) with a new name each call. No repeats
 * knows an audio file by its content, and the journeys' database keeps Tests between runs, so
 * every Test a journey makes needs a recording of its own.
 */
export function silentMp3(times = 1): Buffer {
  const tag = Buffer.alloc(128);
  tag.write("TAG", 0, "latin1");
  tag.write(randomUUID().slice(0, 30), 3, "latin1");
  return Buffer.concat([...Array.from({ length: times }, () => SILENCE), tag]);
}
