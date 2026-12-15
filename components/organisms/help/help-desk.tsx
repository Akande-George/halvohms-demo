"use client";

import { useEffect, useMemo, useState } from "react";
import { BookOpen } from "lucide-react";
import { HELP_AREAS, HELP_TOPICS } from "@/lib/help/topics";
import { canUseTopic } from "@/lib/help/access";
import { topicMatches } from "@/lib/help/search";
import { useSession } from "@/lib/hooks/use-data";
import { personLabel } from "@/lib/permissions";
import { EmptyState } from "@/components/molecules/empty-state";
import { PageHeader } from "@/components/molecules/page-header";
import { SearchField } from "@/components/molecules/search-field";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { HelpTopicCard } from "./help-topic-card";

/**
 * The "How to use" page: search, a role filter, and the topics grouped by area.
 * With `publicView` (the /guide page, before anyone has signed in) every topic is
 * shown, there is no role filter, and each topic says "Pick a role to try this".
 */
export function HelpDesk({ publicView = false }: { publicView?: boolean }) {
  const session = useSession();
  const user = publicView ? null : session.user;
  const [query, setQuery] = useState("");
  const [onlyMine, setOnlyMine] = useState(true);
  const [openIds, setOpenIds] = useState<Set<string>>(new Set());

  // Open the topic named in the address (/help#topic-id) and scroll to it
  useEffect(() => {
    if (!user && !publicView) return;
    function openFromHash() {
      const id = decodeURIComponent(window.location.hash.slice(1));
      const topic = HELP_TOPICS.find((t) => t.id === id);
      if (!topic) return;
      // A topic hidden by the role filter would be unreachable, so show everything
      if (user && !canUseTopic(user, topic)) setOnlyMine(false);
      setOpenIds((ids) => new Set(ids).add(id));
      window.setTimeout(() => document.getElementById(id)?.scrollIntoView({ block: "start" }), 50);
    }
    openFromHash();
    window.addEventListener("hashchange", openFromHash);
    return () => window.removeEventListener("hashchange", openFromHash);
  }, [user, publicView]);

  const visible = useMemo(() => {
    if (!user && !publicView) return [];
    return HELP_TOPICS.filter((t) => (!user || !onlyMine || canUseTopic(user, t)) && topicMatches(t, query));
  }, [user, publicView, onlyMine, query]);

  function toggle(id: string) {
    const opening = !openIds.has(id);
    setOpenIds((ids) => {
      const next = new Set(ids);
      if (opening) next.add(id);
      else next.delete(id);
      return next;
    });
    // Keep the address in step so the link can be copied
    if (opening) window.history.replaceState(null, "", `#${id}`);
  }

  const header = <PageHeader title="How to use" description="Every feature in the demo, with the steps to follow. Topics are written for the people who use them, in plain words." />;
  if (!user && !publicView) {
    return (
      <>
        {header}
        <Skeleton className="h-96 rounded-2xl" aria-busy="true" aria-label="Loading the guide" />
      </>
    );
  }

  return (
    <>
      {header}
      <div className="mb-6 grid gap-3 md:grid-cols-[1fr_auto] md:items-center">
        <SearchField id="help-search" label="Search the guide" placeholder="Search the guide, for example vital signs or claim" value={query} onChange={setQuery} />
        {user && (
          <div className="flex items-center gap-2 rounded-xl border bg-card px-3 py-2.5 shadow-soft">
            <Switch id="help-only-mine" checked={onlyMine} onCheckedChange={setOnlyMine} />
            <Label htmlFor="help-only-mine">Only what my role can use</Label>
          </div>
        )}
      </div>
      <p className="mb-6 text-sm text-muted-foreground" role="status">
        Showing {visible.length} of {HELP_TOPICS.length} topics{user && onlyMine ? ` for ${personLabel(user)}` : ""}.
      </p>

      {visible.length === 0 ? (
        <EmptyState icon={BookOpen} title="Nothing in the guide matches">
          {user && onlyMine ? "Try different words, or turn off \"Only what my role can use\" to search every topic." : "Try different words, for example a button name or a module."}
        </EmptyState>
      ) : (
        <div className="space-y-8">
          {HELP_AREAS.map((area) => {
            const topics = visible.filter((t) => t.area === area);
            if (topics.length === 0) return null;
            return (
              <section key={area} aria-labelledby={`area-${area.replace(/\s+/g, "-").toLowerCase()}`}>
                <h2 id={`area-${area.replace(/\s+/g, "-").toLowerCase()}`} className="mb-3 text-lg font-semibold tracking-tight text-foreground">
                  {area}
                </h2>
                <div className="space-y-3">
                  {topics.map((topic) => (
                    <HelpTopicCard key={topic.id} topic={topic} open={openIds.has(topic.id)} canOpen={!user || canUseTopic(user, topic)} signedOut={!user} onToggle={() => toggle(topic.id)} />
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </>
  );
}
