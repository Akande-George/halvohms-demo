import { LEVEL_EXTRAS, ROLE_LABELS } from "@/lib/permissions";
import type { RoleId } from "@/lib/types";
import { PanelCard } from "@/components/molecules/panel-card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

/** What a senior and a head add on top of each role, for example a Matron on top of a nurse. */
export function LevelTable() {
  const roles = Object.keys(LEVEL_EXTRAS) as RoleId[];
  return (
    <PanelCard title="Access levels within a role" description="Senior and head staff keep everything their role allows and get these extra powers for their own team only (same role, or a department they head).">
      <div className="overflow-x-auto pb-2">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="pl-5">Role</TableHead>
              <TableHead>Senior level adds</TableHead>
              <TableHead className="pr-5">Head level adds</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {roles.map((role) => {
              const levels = LEVEL_EXTRAS[role]!;
              return (
                <TableRow key={role} className="align-top">
                  <TableCell className="pl-5 font-medium">{ROLE_LABELS[role]}</TableCell>
                  {(["senior", "head"] as const).map((level) => (
                    <TableCell key={level} className="max-w-80 whitespace-normal last:pr-5">
                      {levels[level] ? (
                        <>
                          <span className="block text-sm font-medium">{levels[level]!.label}</span>
                          <span className="block text-xs text-muted-foreground">{levels[level]!.adds.join(". ")}.</span>
                        </>
                      ) : (
                        <span className="text-sm text-muted-foreground">No {level} level</span>
                      )}
                    </TableCell>
                  ))}
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
    </PanelCard>
  );
}
