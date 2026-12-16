import { z } from "zod";
import { richTextLength } from "@/lib/utils/rich-text";

type RichTextRules = {
  /** Fewest visible characters (tags are not counted). */
  min?: number;
  minMessage?: string;
  /** Most visible characters (tags are not counted). */
  max?: number;
  maxMessage?: string;
};

/**
 * A zod string for a value typed in the RichTextEditor. Length rules count only the
 * words people can see, so "<p><strong>Hi</strong></p>" counts as 2 characters.
 */
export function richText({ min, minMessage, max, maxMessage }: RichTextRules = {}) {
  return z
    .string()
    .trim()
    .superRefine((value, ctx) => {
      const length = richTextLength(value);
      if (min !== undefined && length < min) {
        ctx.addIssue({ code: "custom", message: minMessage ?? `Write at least ${min} characters` });
      }
      if (max !== undefined && length > max) {
        ctx.addIssue({ code: "custom", message: maxMessage ?? `Keep it under ${max} characters` });
      }
    });
}
