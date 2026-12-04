import type { FileStorage, SignedUpload } from "@/modules/files";

/**
 * The fake file store (spec, Testing Decisions): keeps objects in memory and signs addresses a
 * test can read back. `upload` plays the browser's PUT to a signed upload address and is refused
 * as the real store refuses it: a wrong size, a wrong type or an expired address.
 */
export type FakeStorage = {
  readonly storage: FileStorage;
  /** The browser's PUT to a signed upload address; false when the store would refuse it. */
  readonly upload: (url: string, body: Uint8Array, contentType: string) => boolean;
  readonly keys: () => readonly string[];
  readonly bytesOf: (key: string) => Uint8Array | undefined;
  /** The next `times` removals fail as an unreachable store would. */
  readonly failRemovals: (times: number) => void;
  /** While true, every read fails as an unreachable store would. */
  readonly failReads: (failing: boolean) => void;
  /** Loses an object, as a store emptied by mistake would (ticket 26). */
  readonly lose: (key: string) => void;
  /** Moves the store's own clock, so signed addresses can expire. */
  readonly advance: (seconds: number) => void;
};

type Signed = { readonly key: string; readonly upload: SignedUpload; readonly until: number };

type State = {
  readonly objects: Map<string, Uint8Array>;
  readonly uploads: Map<string, Signed>;
  clock: number;
  failures: number;
  readsFail: boolean;
};

function storageOver(state: State): FileStorage {
  const { objects } = state;
  return {
    put: (key, body) => Promise.resolve(void objects.set(key, body)),
    read: (key, maxBytes) => {
      if (state.readsFail) return Promise.reject(new Error("store unreachable"));
      const bytes = objects.get(key);
      if (bytes === undefined) return Promise.resolve({ found: false });
      if (bytes.byteLength > maxBytes) return Promise.resolve({ found: true, tooLarge: true });
      return Promise.resolve({ found: true, tooLarge: false, bytes });
    },
    remove: (keys) => {
      if (state.failures > 0) {
        state.failures -= 1;
        return Promise.reject(new Error("store unreachable"));
      }
      keys.forEach((key) => objects.delete(key));
      return Promise.resolve();
    },
    signUpload: (key, upload) => {
      const url = `https://store.test/upload/${String(state.uploads.size + 1)}`;
      state.uploads.set(url, { key, upload, until: state.clock + upload.expiresInSeconds });
      return Promise.resolve(url);
    },
    signRead: (key, read) => {
      const query = new URLSearchParams({
        type: read.contentType,
        disposition: read.disposition,
        expires: String(read.expiresInSeconds),
      });
      return Promise.resolve(`https://store.test/read/${key}?${query.toString()}`);
    },
  };
}

function uploadTo(state: State, url: string, body: Uint8Array, contentType: string): boolean {
  const found = state.uploads.get(url);
  if (found === undefined || state.clock > found.until) return false;
  if (body.byteLength !== found.upload.bytes || contentType !== found.upload.contentType)
    return false;
  state.objects.set(found.key, body);
  return true;
}

export function fakeStorage(): FakeStorage {
  const state: State = {
    objects: new Map(),
    uploads: new Map(),
    clock: 0,
    failures: 0,
    readsFail: false,
  };
  return {
    storage: storageOver(state),
    upload: (url, body, contentType) => uploadTo(state, url, body, contentType),
    keys: () => [...state.objects.keys()],
    bytesOf: (key) => state.objects.get(key),
    failRemovals: (times) => {
      state.failures = times;
    },
    failReads: (failing) => {
      state.readsFail = failing;
    },
    lose: (key) => {
      state.objects.delete(key);
    },
    advance: (seconds) => {
      state.clock += seconds;
    },
  };
}
