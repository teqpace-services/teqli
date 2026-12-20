import { TEMPLATES } from "./template-list";
import { SIZES, type Template } from "./templates";

export const KINDS = ["All", "Social", "Print", "Business", "Events"] as const;
const IS: Record<string, (t: Template) => boolean> = {
  Social: (t) => SIZES[t.size][3] === "graphic", Print: (t) => SIZES[t.size][3] === "print",
  Business: (t) => ["Business", "Shop", "Jobs", "Property", "Food", "Health"].includes(t.category), Events: (t) => ["Events", "Birthdays", "Church", "School"].includes(t.category),
};
export const matching = (kind: string, search: string) => TEMPLATES.filter((t) => (IS[kind]?.(t) ?? true) &&
  search.toLowerCase().split(/\s+/).every((w) => `${t.name} ${t.category} ${t.words.title} ${SIZES[t.size][0]}`.toLowerCase().includes(w)));
