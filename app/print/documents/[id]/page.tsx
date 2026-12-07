import { Suspense } from "react";
import { BrowserOnly } from "@/components/atoms/browser-only";
import { PrintableLetter } from "@/components/organisms/print/printable-letter";

/**
 * A letter from the patient record, ready to print. It sits outside the app
 * shell so the menu does not print. The id is read inside <Suspense>.
 */
export default function PrintDocumentPage({ params }: PageProps<"/print/documents/[id]">) {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-muted-foreground">Loading…</div>}>
      {params.then(({ id }) => (
        <BrowserOnly>
          <PrintableLetter id={id} />
        </BrowserOnly>
      ))}
    </Suspense>
  );
}
