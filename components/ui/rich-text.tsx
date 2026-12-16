import { cn } from "cn";
import { isRichText, sanitizeRichText } from "@/lib/utils/rich-text";

/**
 * Shows a value typed in the RichTextEditor: bold, italic, underline and lists.
 * Plain text (older records, seed data) is shown with its line breaks kept.
 * Renders a <div>, so do not put it inside a <p>.
 */
export function RichText({ value, className }: { value: string | undefined | null; className?: string }) {
  if (!value) return null;
  if (!isRichText(value)) {
    return <div className={cn("rich-text whitespace-pre-wrap break-words", className)}>{value}</div>;
  }
  return (
    <div
      className={cn("rich-text break-words", className)}
      // Safe: sanitizeRichText keeps only simple formatting tags and removes every attribute
      dangerouslySetInnerHTML={{ __html: sanitizeRichText(value) }}
    />
  );
}
