/**
 * A pretend browser for scripts/check-data.ts.
 * The data layer saves to window.localStorage; Node has no window, so we
 * give it a tiny in-memory one. Import this file before anything from lib/data.
 */
const storage = new Map<string, string>();

(globalThis as unknown as { window: unknown }).window = {
  addEventListener: () => {},
  localStorage: {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => void storage.set(key, value),
    removeItem: (key: string) => void storage.delete(key),
    get length() {
      return storage.size;
    },
    key: (index: number) => [...storage.keys()][index] ?? null,
  },
};

/** How much the demo data takes up, in KB (browsers allow about 5,000 KB). */
export function storageKb(): number {
  return Math.round([...storage.values()].reduce((total, value) => total + value.length, 0) / 1024);
}
