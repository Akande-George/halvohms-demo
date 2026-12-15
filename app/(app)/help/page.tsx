"use client";

import { HelpDesk } from "@/components/organisms/help/help-desk";

/**
 * "How to use": in-app guide to every feature. Open to every signed-in role,
 * including cleaners and porters, so it is not wrapped in RequirePermission.
 * The page itself filters topics by what the role can use.
 */
export default function HelpPage() {
  return <HelpDesk />;
}
