"use client";

import { isDemoSetUp } from "@/lib/data";
import { useData } from "@/lib/hooks/use-data";
import { HospitalSetup } from "./hospital-setup";
import { RolePicker } from "./role-picker";

/** First visit: ask for the hospital name. After that: "Where to?" */
export function DemoStart() {
  const { data: ready } = useData(() => isDemoSetUp());
  return ready ? <RolePicker /> : <HospitalSetup />;
}
