"use client";

import { CornerDownRight } from "lucide-react";
import { getFacilityTree, type FacilityNode } from "@/lib/data";
import { useData } from "@/lib/hooks/use-data";
import { CodeChip } from "@/components/atoms/code-chip";

const TYPE_LABEL = { "main-hospital": "Main hospital", "sub-hospital": "Sub hospital", clinic: "Clinic", laboratory: "Laboratory", "diagnostic-centre": "Diagnostic centre" } as const;

function Node({ node, depth }: { node: FacilityNode; depth: number }) {
  const f = node.facility;
  return (
    <li>
      {/* Indent each level so sub hospitals and clinics sit under their parent */}
      <div className="flex items-start gap-2 py-1.5" style={{ paddingLeft: depth * 20 }}>
        {depth > 0 && <CornerDownRight aria-hidden className="mt-0.5 size-4 shrink-0 text-faint-foreground" />}
        <div className="min-w-0">
          <p className="text-sm font-medium text-foreground">{f.name}</p>
          <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
            {TYPE_LABEL[f.type]}, {f.address.city} <CodeChip>{f.code}</CodeChip>
          </p>
        </div>
      </div>
      {node.children.length > 0 && (
        <ul>
          {node.children.map((child) => (
            <Node key={child.facility.id} node={child} depth={depth + 1} />
          ))}
        </ul>
      )}
    </li>
  );
}

/** The group's facilities as a tree: main hospital, then the sites under it. */
export function FacilityTree() {
  const { data: tree = [] } = useData(() => getFacilityTree());
  return (
    <ul aria-label="Facilities in the group">
      {tree.map((node) => (
        <Node key={node.facility.id} node={node} depth={0} />
      ))}
    </ul>
  );
}
