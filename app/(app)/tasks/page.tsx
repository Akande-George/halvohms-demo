"use client";

import { useState } from "react";
import { CheckCircle2, MapPin, Sparkles, Truck } from "lucide-react";
import { getTasks, updateTaskStatus } from "@/lib/data";
import { useData, useSession } from "@/lib/hooks/use-data";
import { formatDateTime } from "@/lib/utils/time";
import type { WorkTask } from "@/lib/types";
import { RequirePermission } from "@/components/shell/require-permission";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState, ErrorState } from "@/components/ui/states";

/** Task view for cleaners and porters: big, simple cards that work on a tablet. */
function TaskList() {
  const { user, session } = useSession();
  const [showDone, setShowDone] = useState(false);
  const scope = session?.activeFacility;
  const { data: tasks, error } = useData(() => getTasks({ scope, includeDone: showDone }), [scope, showDone]);
  const [actionError, setActionError] = useState<Error | null>(null);

  function move(task: WorkTask, status: WorkTask["taskStatus"]) {
    try {
      setActionError(null);
      updateTaskStatus(task.id, status);
    } catch (e) {
      setActionError(e as Error);
    }
  }

  return (
    <>
      <PageHeader
        title="My tasks"
        description={user?.role === "porter" ? "Patients and samples to move. Start a job so others know you have it." : "Areas and beds to clean. Finishing a bed clean makes the bed available again."}
        actions={
          <Button variant="secondary" size="sm" onClick={() => setShowDone((v) => !v)}>
            {showDone ? "Hide finished" : "Show finished"}
          </Button>
        }
      />
      {(error || actionError) && <ErrorState error={(error ?? actionError)!} />}
      {tasks && tasks.length === 0 && (
        <div className="rounded-lg border border-line bg-surface">
          <EmptyState icon={CheckCircle2} title="No tasks right now">
            New jobs appear here automatically, for example when a patient is discharged.
          </EmptyState>
        </div>
      )}
      <ul className="grid gap-3 md:grid-cols-2">
        {tasks?.map((task, i) => {
          const Icon = task.taskType === "cleaning" ? Sparkles : Truck;
          const mine = task.assigneeId === user?.id;
          return (
            <li key={task.id} className={`rise rounded-lg border bg-surface p-4 ${task.taskStatus === "done" ? "border-line opacity-70" : "border-line-strong"}`} style={{ animationDelay: `${i * 40}ms` }}>
              <div className="flex items-start gap-3">
                <Icon aria-hidden className="mt-0.5 size-5 shrink-0 text-brand" />
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-ink">{task.description}</p>
                  <p className="mt-1 flex items-center gap-1 text-sm text-ink-soft">
                    <MapPin aria-hidden className="size-3.5" /> {task.location}
                  </p>
                  <p className="mt-1 text-xs text-ink-faint">Due {formatDateTime(task.dueAt)}</p>
                </div>
                <Badge tone={task.taskStatus === "done" ? "ok" : task.taskStatus === "in-progress" ? "brand" : "warn"}>
                  {task.taskStatus === "in-progress" ? (mine ? "You're on it" : "In progress") : task.taskStatus === "done" ? "Done" : "Open"}
                </Badge>
              </div>
              {task.taskStatus !== "done" && (
                <div className="mt-4 flex gap-2">
                  {task.taskStatus === "open" && (
                    <Button className="flex-1" onClick={() => move(task, "in-progress")}>
                      Start
                    </Button>
                  )}
                  <Button className="flex-1" variant={task.taskStatus === "open" ? "secondary" : "primary"} onClick={() => move(task, "done")}>
                    Mark done
                  </Button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}

export default function TasksPage() {
  return (
    <RequirePermission resource="tasks">
      <TaskList />
    </RequirePermission>
  );
}
