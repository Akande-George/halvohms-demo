// Helpers for rich text (bold, italic, underline and lists) typed in the RichTextEditor.
//
// How values are stored:
// - Text with no formatting is stored as plain text, with "\n" between paragraphs.
//   Older records and seed data are plain text too, so everything keeps working.
// - Formatted text is stored as a small, safe subset of HTML, for example
//   "<p>Give <strong>IV artesunate</strong></p><ul><li>Check glucose</li></ul>".
// These functions have no React or browser code, so the data layer and the server can use them.

/** The only tags the editor makes and the only tags we ever show. No attributes are kept. */
const ALLOWED_TAGS = ["p", "br", "strong", "b", "em", "i", "u", "s", "ul", "ol", "li"] as const;
const BLOCK_TAGS = new Set(["p", "li", "ul", "ol", "br"]);

/** True when the value holds editor HTML rather than plain text. */
export function isRichText(value: string | undefined | null): boolean {
  return !!value && /<\/?(p|br|strong|b|em|i|u|s|ul|ol|li)(\s[^>]*)?\/?>/i.test(value);
}

function escapeText(text: string): string {
  return text.replace(/&(?![a-z]+;|#\d+;|#x[0-9a-f]+;)/gi, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function decodeEntities(text: string): string {
  return text
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&amp;/g, "&");
}

/**
 * Makes stored HTML safe to show. It keeps only the allowed tags, drops every attribute
 * (so no links, scripts or event handlers can sneak in) and escapes any other "<" or ">".
 * Works the same on the server and in the browser, so pages hydrate without mismatches.
 */
export function sanitizeRichText(html: string): string {
  const withoutScripts = html.replace(/<(script|style|iframe|object|template)[\s\S]*?<\/\1\s*>/gi, "");
  let out = "";
  let last = 0;
  // Walk every "<...>" tag; text between tags is escaped, tags are kept only if allowed
  for (const match of withoutScripts.matchAll(/<[^>]*>/g)) {
    out += escapeText(withoutScripts.slice(last, match.index));
    const tag = /^<\s*(\/?)\s*([a-z0-9]+)/i.exec(match[0]);
    const name = tag?.[2].toLowerCase();
    if (tag && name && (ALLOWED_TAGS as readonly string[]).includes(name)) {
      out += name === "br" ? "<br>" : `<${tag[1]}${name}>`;
    }
    last = match.index + match[0].length;
  }
  return out + escapeText(withoutScripts.slice(last));
}

/**
 * Turns a stored value (plain or rich) into plain text, for previews, search, audit
 * messages, CSV exports and length checks. List items become "• item" lines.
 */
export function richTextToPlain(value: string | undefined | null): string {
  if (!value) return "";
  if (!isRichText(value)) return value;
  const text = value
    // The editor wraps each list item's text in a <p>; drop it so bullets stay on one line
    .replace(/<li[^>]*>\s*<p[^>]*>/gi, "<li>")
    .replace(/<\/p>\s*<\/li>/gi, "</li>")
    .replace(/<li[^>]*>/gi, "\n• ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/?([a-z0-9]+)[^>]*>/gi, (_tag, name: string) => (BLOCK_TAGS.has(name.toLowerCase()) ? "\n" : ""));
  return decodeEntities(text)
    .replace(/[ \t]+\n/g, "\n")
    // One line per paragraph or bullet, the same as plain text typed in the editor
    .replace(/\n{2,}/g, "\n")
    .trim();
}

/** Number of visible characters, ignoring tags. Used by form validation. */
export function richTextLength(value: string | undefined | null): number {
  return richTextToPlain(value).trim().length;
}

/** Turns a stored value into HTML the editor can load. Plain text lines become paragraphs. */
export function toEditorHtml(value: string | undefined | null): string {
  if (!value) return "";
  if (isRichText(value)) return sanitizeRichText(value);
  return value
    .split("\n")
    .map((line) => `<p>${escapeText(line)}</p>`)
    .join("");
}

/**
 * Turns the editor's HTML back into the value we store. Text with no bold, italic,
 * underline or lists is saved as plain text, so simple notes stay simple.
 */
export function fromEditorHtml(html: string): string {
  const clean = sanitizeRichText(html);
  if (richTextLength(clean) === 0) return "";
  const hasFormatting = /<(strong|b|em|i|u|s|ul|ol|li)>/i.test(clean);
  if (hasFormatting) return clean;
  // Only paragraphs and line breaks: store as plain text
  const paragraphs = clean.match(/<p>[\s\S]*?<\/p>/gi) ?? [clean];
  return paragraphs
    .map((p) => decodeEntities(p.replace(/<br>/gi, "\n").replace(/<\/?p>/gi, "")))
    .join("\n")
    .trim();
}

/**
 * For fields that must be one line (reasons, short notes): plain text is squashed onto one
 * line as before; formatted text is kept as it is.
 */
export function oneLineUnlessRich(text: string): string {
  if (isRichText(text)) return text.trim();
  return text.replace(/[\r\n\u2028\u2029]+/g, " ").replace(/\s{2,}/g, " ").trim();
}
