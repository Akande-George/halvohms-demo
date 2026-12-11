import { cn } from "@/lib/utils/cn";

/** The Halvo HMS logo mark: a medical cross inside a rounded indigo square. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <span aria-hidden className={cn("grid size-8 shrink-0 place-items-center rounded-lg bg-gradient-to-br from-[#5d58c0] to-[#3b3787] shadow-sm ring-1 ring-black/5", className)}>
      <svg viewBox="0 0 24 24" className="size-[58%] text-white" fill="currentColor">
        {/* Rounded medical cross */}
        <path d="M9.5 3.5a1.5 1.5 0 0 1 1.5-1.5h2a1.5 1.5 0 0 1 1.5 1.5V9.5h6a1.5 1.5 0 0 1 1.5 1.5v2a1.5 1.5 0 0 1-1.5 1.5h-6v6A1.5 1.5 0 0 1 13 22h-2a1.5 1.5 0 0 1-1.5-1.5v-6h-6A1.5 1.5 0 0 1 2 13v-2a1.5 1.5 0 0 1 1.5-1.5h6v-6Z" />
      </svg>
    </span>
  );
}
