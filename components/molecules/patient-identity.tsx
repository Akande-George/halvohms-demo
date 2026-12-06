import { CodeChip } from "@/components/atoms/code-chip";
import { InitialsAvatar } from "@/components/atoms/initials-avatar";
import { cn } from "@/lib/utils/cn";

const SEX: Record<string, string> = { male: "Male", female: "Female", other: "Other", unknown: "Sex not recorded" };

/** Avatar, name, age and sex, and the MPI id: how a patient appears in lists. */
export function PatientIdentity({
  given,
  family,
  name,
  age,
  gender,
  mpiId,
  size = "md",
}: {
  given: string;
  family: string;
  name: string;
  age: number;
  gender: string;
  mpiId?: string;
  size?: "md" | "lg";
}) {
  // The large version heads the chart and consultation pages, so its name is the page's h1
  const Box = size === "lg" ? "div" : "span";
  const Name = size === "lg" ? "h1" : "span";
  return (
    <Box className="flex min-w-0 items-center gap-3">
      <InitialsAvatar given={given} family={family} className={size === "lg" ? "size-14 text-base" : "size-9"} />
      <Box className="min-w-0">
        <Name className={cn("block truncate font-semibold text-foreground", size === "lg" ? "text-xl tracking-tight md:text-2xl" : "text-sm")}>{name}</Name>
        <Box className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
          {age} {age === 1 ? "year" : "years"} · {SEX[gender] ?? gender}
          {mpiId && <CodeChip>{mpiId}</CodeChip>}
        </Box>
      </Box>
    </Box>
  );
}
