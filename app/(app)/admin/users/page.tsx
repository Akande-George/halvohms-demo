import { Suspense } from "react";
import { UsersDesk } from "@/components/organisms/admin/users-desk";
import { RequirePermission } from "@/components/templates/require-permission";

/** Users and roles. `?tab=roles` opens the permissions table; `?add=1` opens "Add staff member". */
export default function UsersPage({ searchParams }: PageProps<"/admin/users">) {
  return (
    <Suspense>
      {searchParams.then(({ tab, add }) => (
        <RequirePermission resource="users">
          <UsersDesk initialTab={typeof tab === "string" ? tab : undefined} openAdd={add === "1"} />
        </RequirePermission>
      ))}
    </Suspense>
  );
}
