"use client";

/**
 * React hooks for the demo data. Components read data with useData(),
 * and re-render automatically whenever anything in the data layer changes.
 * Only use these inside <BrowserOnly>.
 */
import { useMemo, useSyncExternalStore } from "react";
import { getCurrentUser, getSession, getVersion, subscribe } from "@/lib/data";

/** A number that goes up every time the demo data changes. */
export function useDataVersion(): number {
  return useSyncExternalStore(subscribe, getVersion, () => 0);
}

export type DataResult<T> = { data: T; error: null } | { data: undefined; error: Error };

/**
 * Run a data-layer read and keep the result until the data changes.
 * Errors (for example "your role cannot view billing") are returned, not thrown,
 * so the page can show a friendly message.
 *
 *   const { data: patients, error } = useData(() => getPatients({ search }), [search]);
 */
export function useData<T>(read: () => T, deps: readonly (string | number | boolean | null | undefined)[] = []): DataResult<T> {
  const version = useDataVersion();
  // Turn the inputs into one string so the dependency list below can stay fixed
  const inputs = JSON.stringify(deps);
  return useMemo<DataResult<T>>(
    () => {
      try {
        return { data: read(), error: null };
      } catch (error) {
        return { data: undefined, error: error as Error };
      }
    },
    // `read` is a new function on every render; the deps say when to run it again
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [version, inputs],
  );
}

/** The signed-in staff member and their session (or nulls). */
export function useSession() {
  const { data } = useData(() => ({ session: getSession(), user: getCurrentUser() }));
  return data ?? { session: null, user: null };
}
