"use client";

import { useEffect } from "react";
import { isDemoSetUp, trackDemoVisit } from "@/lib/data";
import { useData } from "@/lib/hooks/use-data";
import { HospitalSetup } from "./hospital-setup";
import { RolePicker } from "./role-picker";

/** First visit: ask for the hospital name. After that: "Where to?" */
export function DemoStart() {
  const { data: ready } = useData(() => isDemoSetUp());
  // Someone who already gave their email is back: count the visit (once a day)
  useEffect(() => trackDemoVisit(), []);
  return ready ? <RolePicker /> : <HospitalSetup />;
}
