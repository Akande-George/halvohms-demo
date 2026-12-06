"use client";

import { use, type ReactNode } from "react";
import { browser } from "react-dom";

/**
 * The demo keeps its data in this browser's storage, which the server cannot
 * see. Anything inside <BrowserOnly> is skipped on the server and drawn only in
 * the browser. Always put it inside a <Suspense> whose fallback is a skeleton.
 */
export function BrowserOnly({ children }: { children: ReactNode }) {
  use(browser("Demo data lives in this browser's storage."));
  return children;
}
