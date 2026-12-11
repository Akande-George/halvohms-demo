"use client";

import { useSearchParams } from "next/navigation";
import { can } from "@/lib/permissions";
import { useSession } from "@/lib/hooks/use-data";
import { PageHeader } from "@/components/molecules/page-header";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DeathRegister } from "./death-register";
import { MortuaryBoard } from "./mortuary-board";

/** Deaths and mortuary: the mortuary board (mortuary staff only) and the death register (everyone allowed in). */
export function DeathsDesk() {
  const { user, session } = useSession();
  // Links can open the register directly: /deaths?tab=register
  const wanted = useSearchParams().get("tab");
  if (!user) return null;
  const scope = session?.activeFacility ?? "all";
  const mortuary = can(user.role, "mortuary", "view");
  return (
    <>
      <PageHeader
        title="Deaths and mortuary"
        description={mortuary ? "Receive bodies, clear coroner cases, release to families, and the death register." : "Every death certified here, with its cause and certificate."}
      />
      <Tabs defaultValue={mortuary && wanted !== "register" ? "mortuary" : "register"} className="gap-4">
        <TabsList>
          {mortuary && <TabsTrigger value="mortuary">Mortuary</TabsTrigger>}
          <TabsTrigger value="register">Death register</TabsTrigger>
        </TabsList>
        {mortuary && (
          <TabsContent value="mortuary">
            <MortuaryBoard scope={scope} canCreate={can(user.role, "mortuary", "create")} canUpdate={can(user.role, "mortuary", "update")} canRelease={can(user.role, "mortuary", "approve")} />
          </TabsContent>
        )}
        <TabsContent value="register">
          <DeathRegister scope={scope} />
        </TabsContent>
      </Tabs>
    </>
  );
}
