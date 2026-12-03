import { z } from "zod";

import { keptValue } from "./kept";

// Ticket 20: what a running test keeps in the browser beside its answers (highlights and flags),
// so that it survives a reload of the Attempt. What is read back is checked: a value changed by
// hand, or broken, is dropped rather than trusted.

const numbers = z.array(z.number().int());

function memoryStorage(): Storage {
  const items = new Map<string, string>();
  return {
    get length() {
      return items.size;
    },
    clear: () => {
      items.clear();
    },
    getItem: (key) => items.get(key) ?? null,
    key: () => null,
    removeItem: (key) => {
      items.delete(key);
    },
    setItem: (key, value) => {
      items.set(key, value);
    },
  };
}

describe("a value kept in the browser", () => {
  it("starts empty, keeps what is set and reads it back after a reload", () => {
    const storage = memoryStorage();
    const first = keptValue({ key: "k", schema: numbers, empty: [], storage: () => storage });
    expect(first.get()).toEqual([]);
    first.set([3, 7]);
    expect(first.get()).toEqual([3, 7]);
    const again = keptValue({ key: "k", schema: numbers, empty: [], storage: () => storage });
    expect(again.get()).toEqual([3, 7]);
  });

  it("gives the same value each time it is asked, until it changes", () => {
    const kept = keptValue({ key: "k", schema: numbers, empty: [], storage: memoryStorage });
    expect(kept.get()).toBe(kept.get());
  });

  it("tells those listening when it changes, and stops when asked", () => {
    const kept = keptValue({ key: "k", schema: numbers, empty: [], storage: memoryStorage });
    const heard = vi.fn();
    const stop = kept.subscribe(heard);
    kept.set([1]);
    stop();
    kept.set([2]);
    expect(heard).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["broken text", "{not json"],
    ["the wrong shape", JSON.stringify({ html: "<script>alert(1)</script>" })],
  ])("drops %s read back", (_case, text) => {
    const storage = memoryStorage();
    storage.setItem("k", text);
    const kept = keptValue({ key: "k", schema: numbers, empty: [], storage: () => storage });
    expect(kept.get()).toEqual([]);
  });

  it("still works where the browser keeps nothing", () => {
    const kept = keptValue({ key: "k", schema: numbers, empty: [], storage: () => null });
    kept.set([4]);
    expect(kept.get()).toEqual([4]);
  });

  it("still works where the browser refuses to keep it", () => {
    const storage = memoryStorage();
    storage.setItem = () => {
      throw new Error("full");
    };
    const kept = keptValue({ key: "k", schema: numbers, empty: [], storage: () => storage });
    kept.set([5]);
    expect(kept.get()).toEqual([5]);
  });
});
