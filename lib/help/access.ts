/**
 * Which guide topics a person can use. Uses the same permission check as the
 * menu, so the guide never advertises a page the role would be blocked from.
 */
import { can, RESOURCES, type Resource, type Who } from "@/lib/permissions";
import type { HelpResource, HelpTopic } from "./types";

function isRealResource(resource: HelpResource): resource is Resource {
  return (RESOURCES as readonly string[]).includes(resource);
}

/** The check the "Only what my role can use" switch applies to one topic. */
export function canUseTopic(who: Who, topic: Pick<HelpTopic, "resource" | "action">): boolean {
  if (topic.resource === "open") return true;
  if (isRealResource(topic.resource)) return can(who, topic.resource, topic.action ?? "view");
  return false;
}

/** True for a resource name this build knows (used by the data check). */
export function isKnownHelpResource(resource: string): boolean {
  return resource === "open" || (RESOURCES as readonly string[]).includes(resource);
}
