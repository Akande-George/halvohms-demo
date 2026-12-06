/**
 * Join Tailwind class names, letting later classes win over earlier ones:
 * cn("px-2 h-8", big && "h-11") → "px-2 h-11".
 * shadcn's own components import the same helper straight from the "cn" package.
 */
export { cn } from "cn";
