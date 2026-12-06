import type { Claim } from "@/lib/types";
import { formatNaira } from "@/lib/utils/money";
import { CodeChip } from "@/components/atoms/code-chip";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";

/** Claim lines with their code system (LOINC for tests, ATC for drugs, CPT for scans and procedures). */
export function ClaimItemsTable({ claim }: { claim: Claim }) {
  return (
    <Table>
      <TableHeader>
        <TableRow className="bg-muted/60 hover:bg-muted/60">
          <TableHead className="pl-5">Item</TableHead>
          <TableHead className="text-right">Qty</TableHead>
          <TableHead className="hidden text-right sm:table-cell">Unit price</TableHead>
          <TableHead className="pr-5 text-right">Claimed</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {claim.items.map((item) => (
          <TableRow key={item.sequence}>
            <TableCell className="pl-5 whitespace-normal">
              <span className="block">{item.code.display}</span>
              <span className="text-xs text-muted-foreground">
                {item.code.system} <CodeChip>{item.code.code}</CodeChip>
              </span>
            </TableCell>
            <TableCell className="text-right tabular-nums">{item.quantity}</TableCell>
            <TableCell className="hidden text-right tabular-nums sm:table-cell">{formatNaira(item.unitPriceKobo)}</TableCell>
            <TableCell className="pr-5 text-right tabular-nums">{formatNaira(item.netKobo)}</TableCell>
          </TableRow>
        ))}
      </TableBody>
      <TableFooter>
        <TableRow className="font-semibold">
          <TableCell className="pl-5" colSpan={2}>
            Total claimed
          </TableCell>
          <TableCell className="hidden sm:table-cell" />
          <TableCell className="pr-5 text-right tabular-nums">{formatNaira(claim.totalKobo)}</TableCell>
        </TableRow>
      </TableFooter>
    </Table>
  );
}
