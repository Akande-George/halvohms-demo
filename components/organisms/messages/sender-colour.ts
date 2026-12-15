/**
 * A stable colour for each sender, so a person always looks the same in a chat.
 * Class names are written out in full so Tailwind can find them.
 * Contrast: white on the -700 avatar and the -800 name on the page background are both above 4.5:1.
 */
const PALETTE = [
  { avatar: "bg-blue-700", name: "text-blue-800", bubble: "bg-blue-50" },
  { avatar: "bg-emerald-700", name: "text-emerald-800", bubble: "bg-emerald-50" },
  { avatar: "bg-purple-700", name: "text-purple-800", bubble: "bg-purple-50" },
  { avatar: "bg-rose-700", name: "text-rose-800", bubble: "bg-rose-50" },
  { avatar: "bg-amber-800", name: "text-amber-900", bubble: "bg-amber-50" },
  { avatar: "bg-teal-700", name: "text-teal-800", bubble: "bg-teal-50" },
  { avatar: "bg-pink-700", name: "text-pink-800", bubble: "bg-pink-50" },
  { avatar: "bg-cyan-800", name: "text-cyan-900", bubble: "bg-cyan-50" },
] as const;

/** Same id always gives the same colour set. */
export function senderColour(senderId: string) {
  let hash = 0;
  for (const ch of senderId) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return PALETTE[hash % PALETTE.length];
}

const TITLES = new Set(["dr", "mr", "mrs", "miss", "ms", "pharm", "prof", "engr", "nurse"]);

/** "Dr Chinedu Okafor" becomes "CO". */
export function initialsOf(name: string): string {
  const words = name
    .split(/\s+/)
    .filter((w) => w && !TITLES.has(w.replace(/\./g, "").toLowerCase()));
  const letters = words.length > 1 ? [words[0], words[words.length - 1]] : words;
  return letters.map((w) => w[0]).join("").toUpperCase() || "?";
}
