import { CodeChip } from "@/components/atoms/code-chip";
import { SearchField } from "./search-field";

export interface CodeOption {
  key: string;
  title: string;
  subtitle?: string;
  /** ICD-10, LOINC, ATC or CPT code shown as a chip */
  code?: string;
  /** Right-hand note, e.g. a price */
  meta?: string;
}

/**
 * Search a code list (ICD-10, lab tests, imaging, drugs) and pick one.
 * The parent does the searching and passes the matches in.
 */
export function CodeSearch({
  id,
  label,
  placeholder,
  query,
  onQuery,
  options,
  onPick,
  minChars = 2,
  addLabel,
  onAddNew,
}: {
  id: string;
  label: string;
  placeholder: string;
  query: string;
  onQuery: (query: string) => void;
  options: CodeOption[];
  onPick: (key: string) => void;
  minChars?: number;
  /** When nothing matches, offer to add what was typed, e.g. "to the diagnosis list" */
  addLabel?: string;
  onAddNew?: (text: string) => void;
}) {
  const open = query.trim().length >= minChars;
  return (
    <div className="space-y-2">
      <SearchField id={id} value={query} onChange={onQuery} label={label} placeholder={placeholder} />
      {open && (
        <ul className="max-h-64 divide-y overflow-y-auto rounded-lg border bg-card" aria-label={`${label}: matches`}>
          {options.length === 0 && (
            <li className="flex flex-wrap items-center gap-2 px-3 py-3 text-sm text-muted-foreground">
              <span className="flex-1">Nothing matches “{query.trim()}”.</span>
              {onAddNew && (
                <button type="button" onClick={() => onAddNew(query.trim())} className="rounded-md px-2 py-1 font-medium text-primary hover:bg-accent focus-visible:bg-accent focus-visible:outline-none">
                  Add “{query.trim()}” {addLabel ?? "to the list"}
                </button>
              )}
            </li>
          )}
          {options.map((o) => (
            <li key={o.key}>
              <button
                type="button"
                onClick={() => {
                  onPick(o.key);
                  onQuery("");
                }}
                className="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-accent focus-visible:bg-accent focus-visible:outline-none"
              >
                {o.code && <CodeChip>{o.code}</CodeChip>}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-foreground">{o.title}</span>
                  {o.subtitle && <span className="block truncate text-xs text-muted-foreground">{o.subtitle}</span>}
                </span>
                {o.meta && <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{o.meta}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
