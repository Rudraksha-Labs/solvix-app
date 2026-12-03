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
