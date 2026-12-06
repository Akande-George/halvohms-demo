/**
 * Task view for cleaners and porters: a simple list of jobs to do.
 * Discharges create cleaning tasks automatically (see inpatient.ts).
 */
import type { FacilityScope, ID, WorkTask } from "@/lib/types";
import { assertCan, requireFacility, resolveScope } from "./access";
import { NotFoundError, RuleError } from "./errors";
import { activeOnly, findRecord, insertRecord, listRecords, updateRecord } from "./records";

/** Open tasks first, then by due time. `mine` shows tasks I picked up plus unassigned ones. */
export function getTasks(filter: { scope?: FacilityScope; mine?: boolean; includeDone?: boolean } = {}): WorkTask[] {
  const user = assertCan("tasks", "view");
  const ids = resolveScope(filter.scope);
  const myType = user.role === "cleaner" ? "cleaning" : user.role === "porter" ? "porterage" : null;
  return activeOnly(listRecords("workTasks"))
    .filter((t) => ids.includes(t.facilityId))
    .filter((t) => !myType || t.taskType === myType)
    .filter((t) => !filter.mine || !t.assigneeId || t.assigneeId === user.id)
    .filter((t) => filter.includeDone || t.taskStatus !== "done")
    .sort((a, b) => Number(a.taskStatus === "done") - Number(b.taskStatus === "done") || a.dueAt.localeCompare(b.dueAt));
}

export function createTask(input: Pick<WorkTask, "taskType" | "description" | "location" | "dueAt" | "assigneeId">, facilityId?: ID): WorkTask {
  const user = assertCan("tasks", "create");
  return insertRecord("workTasks", { facilityId: requireFacility(facilityId), ...input, taskStatus: "open" }, user.id, "task");
}

/** Pick up a task (it becomes mine and in progress) or mark it done. */
export function updateTaskStatus(id: ID, taskStatus: WorkTask["taskStatus"]): WorkTask {
  const user = assertCan("tasks", "update");
  const task = findRecord("workTasks", id);
  if (!task) throw new NotFoundError("Task", id);
  if (task.assigneeId && task.assigneeId !== user.id && user.role !== "facility-admin" && user.role !== "group-super-admin") {
    throw new RuleError("Someone else is doing this task.");
  }
  const updated = updateRecord("workTasks", id, { taskStatus, assigneeId: task.assigneeId ?? user.id }, user.id);
  // A finished terminal clean frees the bed
  if (taskStatus === "done" && task.taskType === "cleaning") {
    // The bed label is written in the task text, e.g. "... bed FMW-A2"
    const text = `${task.description} ${task.location} `;
    const bed = activeOnly(listRecords("beds")).find((b) => b.facilityId === task.facilityId && b.bedStatus === "cleaning" && text.includes(`bed ${b.label} `));
    if (bed) updateRecord("beds", bed.id, { bedStatus: "available" }, user.id);
  }
  return updated;
}
