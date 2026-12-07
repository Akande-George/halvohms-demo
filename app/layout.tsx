import type { Metadata } from "next";
import { Geist_Mono, Plus_Jakarta_Sans } from "next/font/google";
import { DemoBanner } from "@/components/organisms/demo-banner";
import { TooltipProvider } from "@/components/ui/tooltip";
import "./globals.css";

// Plus Jakarta Sans for the interface, Geist Mono for codes (MRN, ICD-10, LOINC)
const sans = Plus_Jakarta_Sans({ variable: "--font-app-sans", subsets: ["latin"], weight: ["400", "500", "600", "700", "800"] });
const mono = Geist_Mono({ variable: "--font-app-mono", subsets: ["latin"], weight: ["400", "500"] });

export const metadata: Metadata = {
  title: "MEDhub demo",
  description: "MEDhub hospital management system: a demo for multi-facility hospitals, with fake Nigerian data.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en-NG" className={`${sans.variable} ${mono.variable} h-full antialiased`}>
      {/* Fixed-height page: the banner stays on top, the area below scrolls */}
      <body className="flex h-svh flex-col print:block print:h-auto">
        <TooltipProvider delayDuration={300}>
          <DemoBanner />
          <div className="flex min-h-0 flex-1 flex-col overflow-y-auto print:block print:overflow-visible">{children}</div>
        </TooltipProvider>
      </body>
    </html>
  );
}
