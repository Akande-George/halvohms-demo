"use client";

import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";
import { Archive, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export interface ConfirmOptions {
  title: string;
  /** What will happen, in one or two plain sentences */
  description: ReactNode;
  confirmLabel: string;
  /** "permanent" for clinical saves, "archive" for hiding setup items */
  kind?: "permanent" | "archive" | "plain";
  /** Optional summary of what is about to be saved */
  details?: ReactNode;
}

type Ask = (options: ConfirmOptions) => Promise<boolean>;
const ConfirmContext = createContext<Ask | null>(null);

/** The usual wording for a save that goes into the patient's record for good. */
export const PERMANENT_NOTE = "Once saved it becomes part of the patient's permanent record. It cannot be deleted, only marked as entered in error, and the change is logged.";

/**
 * One shared "Are you sure?" dialog for the whole app.
 * Usage: `const confirm = useConfirm(); if (!(await confirm({...}))) return;`
 */
export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [options, setOptions] = useState<ConfirmOptions | null>(null);
  const answer = useRef<(ok: boolean) => void>(undefined);

  const ask = useCallback<Ask>((next) => {
    setOptions(next);
    return new Promise<boolean>((resolve) => {
      answer.current = resolve;
    });
  }, []);

  function close(ok: boolean) {
    answer.current?.(ok);
    answer.current = undefined;
    setOptions(null);
  }

  const Icon = options?.kind === "archive" ? Archive : ShieldCheck;
  return (
    <ConfirmContext.Provider value={ask}>
      {children}
      <Dialog open={!!options} onOpenChange={(o) => !o && close(false)}>
        <DialogContent className="rounded-2xl sm:max-w-md" onOpenAutoFocus={(e) => e.preventDefault()}>
          {options && (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <Icon aria-hidden className="size-5 text-primary" />
                  {options.title}
                </DialogTitle>
                <DialogDescription>{options.description}</DialogDescription>
              </DialogHeader>
              {options.details && <div className="max-h-56 overflow-y-auto rounded-xl border bg-muted/40 p-3 text-sm">{options.details}</div>}
              <DialogFooter>
                <Button variant="outline" onClick={() => close(false)} autoFocus>
                  Go back
                </Button>
                <Button variant={options.kind === "archive" ? "destructive" : "default"} onClick={() => close(true)}>
                  {options.confirmLabel}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </ConfirmContext.Provider>
  );
}

export function useConfirm(): Ask {
  const ask = useContext(ConfirmContext);
  // Outside the provider (should not happen) fall back to the browser's own prompt
  return ask ?? (async (o) => window.confirm(`${o.title}\n\n${typeof o.description === "string" ? o.description : ""}`));
}

/** A short "label: value" list for the confirm dialog's summary box. Empty values are left out. */
export function SummaryList({ rows }: { rows: [string, ReactNode][] }) {
  const shown = rows.filter(([, v]) => v !== undefined && v !== null && v !== "");
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
      {shown.map(([label, value]) => (
        <div key={label} className="contents">
          <dt className="text-muted-foreground">{label}</dt>
          <dd className="min-w-0 break-words whitespace-pre-line">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
