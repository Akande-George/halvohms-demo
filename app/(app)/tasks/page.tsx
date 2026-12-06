"use client";

import { TaskList } from "@/components/organisms/task-list";
import { RequirePermission } from "@/components/templates/require-permission";

export default function TasksPage() {
  return (
    <RequirePermission resource="tasks">
      <TaskList />
    </RequirePermission>
  );
}
