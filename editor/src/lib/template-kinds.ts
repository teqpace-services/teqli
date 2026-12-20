import { TEMPLATES } from "./template-list";
import { SIZES, type Template } from "./templates";

export const KINDS = ["All", "Social", "Print", "Business", "Events"] as const;
const IS: Record<string, (t: Template) => boolean> = {
  Social: (t) => SIZES[t.size][3] === "graphic", Print: (t) => SIZES[t.size][3] === "print",
  Business: (t) => ["Business", "Shop", "Jobs", "Property", "Food", "Health"].includes(t.category), Events: (t) => ["Events", "Birthdays", "Church", "School"].includes(t.category),
};
export const matching = (kind: string, search: string) => TEMPLATES.filter((t) => (IS[kind]?.(t) ?? true) &&
  search.toLowerCase().split(/\s+/).every((w) => `${t.name} ${t.category} ${t.words.title} ${SIZES[t.size][0]}`.toLowerCase().includes(w)));

/** One of each category in turn, so the first few show how much there is. */
export function mixed(all: Template[]): Template[] {
  const by = new Map<string, Template[]>();
  for (const t of all) by.set(t.category, [...(by.get(t.category) ?? []), t]);
  const out: Template[] = [];
  for (let i = 0; out.length < all.length; i++) for (const list of by.values()) if (list[i]) out.push(list[i]);
  return out;
}
