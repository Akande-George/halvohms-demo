"use client";

import { useState } from "react";
import { TriangleAlert } from "lucide-react";
import { acknowledgeAnnouncement, getMyUrgentNotices, markAnnouncementRead } from "@/lib/data";
import { useData } from "@/lib/hooks/use-data";
import { AnnouncementReader } from "./announcement-reader";

/**
 * Red bar above the top bar for the oldest urgent notice you have not acknowledged yet.
 * "Read" opens the full text without acknowledging; "Got it" acknowledges and shows the next one.
 */
export function UrgentBar() {
  const { data: notices } = useData(() => getMyUrgentNotices());
  const [reading, setReading] = useState(false);
  const [error, setError] = useState("");
  const first = notices?.[0];
  if (!first) return null;

  function read() {
    try {
      markAnnouncementRead(first!.id);
    } catch {
      // Reading still works if the receipt cannot be saved
    }
    setReading(true);
  }

  function gotIt() {
    try {
      acknowledgeAnnouncement(first!.id);
      setError("");
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <>
      <div role="alert" className="flex flex-wrap items-center gap-x-4 gap-y-2 bg-red-700 px-4 py-2.5 text-white md:px-8">
        <TriangleAlert aria-hidden className="size-5 shrink-0" />
        <p className="min-w-0 flex-1 basis-60 text-sm">
          <span className="font-semibold">{first.title}</span>
          <span className="opacity-90"> · from {first.sender.name}</span>
          {error && <span className="ml-2 font-semibold">{error}</span>}
          {notices.length > 1 && <span className="ml-2 rounded bg-white/20 px-1.5 py-0.5 text-xs">1 of {notices.length}</span>}
        </p>
        <div className="flex gap-2">
          <button type="button" onClick={read} className="h-8 rounded-md border border-white/70 px-3 text-sm font-medium outline-none hover:bg-white/15 focus-visible:ring-2 focus-visible:ring-white">
            Read
          </button>
          <button type="button" onClick={gotIt} className="h-8 rounded-md bg-white px-3 text-sm font-semibold text-red-800 outline-none hover:bg-red-50 focus-visible:ring-2 focus-visible:ring-white">
            Got it
          </button>
        </div>
      </div>
      <AnnouncementReader notice={reading ? first : null} onClose={() => setReading(false)} />
    </>
  );
}
