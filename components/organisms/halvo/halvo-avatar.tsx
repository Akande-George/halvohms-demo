import { cn } from "@/lib/utils/cn";

/**
 * Halvo's face: a friendly robot doctor, drawn in code (no image file).
 * A rounded indigo head with a light face plate, round eyes and a smile, a little
 * antenna, a white doctor's cap with a red cross, and a teal stethoscope round the neck.
 * Pure decoration (aria-hidden): whatever holds it gives the name, such as the "Ask Halvo" button.
 * `blink` makes the eyes blink every few seconds (off when the device asks for less motion).
 */
export function HalvoAvatar({ size = 32, blink = false, className }: { size?: number; blink?: boolean; className?: string }) {
  return (
    <svg aria-hidden data-testid="halvo-avatar" width={size} height={size} viewBox="0 0 64 64" fill="none" className={cn("shrink-0", className)}>
      {/* Stethoscope tube, behind the head, looping under the chin */}
      <path d="M11 38c-4 12 8 22 21 21 13 1 25-9 21-21" stroke="#36B7A5" strokeWidth="3" strokeLinecap="round" />
      {/* Antenna */}
      <path d="M32 9V4" stroke="#26334A" strokeWidth="2.5" strokeLinecap="round" />
      <circle cx="32" cy="3.6" r="2.8" fill="#36B7A5" />
      {/* Ears */}
      <rect x="7" y="29" width="6" height="12" rx="3" fill="#6C83D5" />
      <rect x="51" y="29" width="6" height="12" rx="3" fill="#6C83D5" />
      {/* Head, with a light rim so it still shows on the indigo button */}
      <rect x="11.5" y="16" width="41" height="36" rx="13" fill="#4A45A8" stroke="#EAF0FF" strokeWidth="1.5" />
      {/* Face plate */}
      <rect x="17" y="24" width="30" height="22" rx="9" fill="#F5F7FF" />
      {/* Eyes (they blink together) */}
      <g className={blink ? "halvo-blink" : undefined}>
        <circle cx="26" cy="33.5" r="3.3" fill="#26334A" />
        <circle cx="38" cy="33.5" r="3.3" fill="#26334A" />
        <circle cx="27.1" cy="32.4" r="1" fill="#FFFFFF" />
        <circle cx="39.1" cy="32.4" r="1" fill="#FFFFFF" />
      </g>
      {/* Smile and rosy cheeks */}
      <path d="M27.5 40c2.6 2.6 6.4 2.6 9 0" stroke="#26334A" strokeWidth="2" strokeLinecap="round" />
      <circle cx="21.5" cy="39.5" r="1.8" fill="#F4A7B0" />
      <circle cx="42.5" cy="39.5" r="1.8" fill="#F4A7B0" />
      {/* Doctor's cap with a red medical cross */}
      <path d="M17 17.5c0-6 6.5-9.5 15-9.5s15 3.5 15 9.5v2.5H17z" fill="#FFFFFF" stroke="#C9D2F0" strokeWidth="1.2" />
      <rect x="30.4" y="9.6" width="3.2" height="8.4" rx="0.8" fill="#E5484D" />
      <rect x="27.8" y="12.2" width="8.4" height="3.2" rx="0.8" fill="#E5484D" />
      {/* Stethoscope chest piece */}
      <circle cx="32" cy="58.5" r="4" fill="#36B7A5" stroke="#FFFFFF" strokeWidth="1.2" />
      <circle cx="32" cy="58.5" r="1.6" fill="#FFFFFF" />
    </svg>
  );
}
