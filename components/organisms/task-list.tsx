"use client";

import { useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { getTasks, updateTaskStatus } from "@/lib/data";
import { useData, useSession } from "@/lib/hooks/use-data";
import { formatDateTime } from "@/lib/utils/time";
import type { WorkTask } from "@/lib/types";
import { EmptyState } from "@/components/molecules/empty-state";
import { ErrorState } from "@/components/molecules/error-state";
import { PageHeader } from "@/components/molecules/page-header";
import { TaskCard } from "@/components/molecules/task-card";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

/** Task view for cleaners and porters. */
export function TaskList() {
  const { user, session } = useSession();
  const [showDone, setShowDone] = useState(false);
  const [actionError, setActionError] = useState<Error | null>(null);
  const scope = session?.activeFacility;
  const { data: tasks, error } = useData(() => getTasks({ scope, includeDone: showDone }), [scope, showDone]);

  function move(task: WorkTask, status: WorkTask["taskStatus"]) {
    try {
      setActionError(null);
      updateTaskStatus(task.id, status);
    } catch (e) {
      setActionError(e as Error);
    }
  }

  const shownError = error ?? actionError;
  return (
    <>
      <PageHeader
        title="My tasks"
        description={user?.role === "porter" ? "Patients and samples to move. Start a job so others know you have it." : "Areas and beds to clean. Finishing a bed clean makes the bed available again."}
        actions={
          <Button variant="outline" size="sm" onClick={() => setShowDone((v) => !v)}>
            {showDone ? "Hide finished" : "Show finished"}
          </Button>
        }
      />
      {shownError && (
        <div className="mb-4">
          <ErrorState error={shownError} />
        </div>
      )}
      {!tasks && !error && (
        <div className="grid gap-3 md:grid-cols-2">
          <Skeleton className="h-36" />
          <Skeleton className="h-36" />
        </div>
      )}
      {tasks?.length === 0 && (
        <Card>
          <EmptyState icon={CheckCircle2} title="No tasks right now">
            New jobs appear here automatically, for example when a patient is discharged.
          </EmptyState>
        </Card>
      )}
      <ul className="grid gap-3 md:grid-cols-2">
        {tasks?.map((task, i) => (
          <li key={task.id}>
            <TaskCard
              kind={task.taskType}
              description={task.description}
              location={task.location}
              due={formatDateTime(task.dueAt)}
              status={task.taskStatus}
              mine={task.assigneeId === user?.id}
              index={i}
              onStart={() => move(task, "in-progress")}
              onDone={() => move(task, "done")}
            />
          </li>
        ))}
      </ul>
    </>
  );
}
