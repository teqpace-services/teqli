import { expect, test, vi } from "vitest";

vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {} }));
const root = { dataset: { look: "dark" } };
vi.stubGlobal("document", { documentElement: root });
const { seen } = await import("../src/lib/look");
const { contrast } = await import("../src/lib/looks");

test("dark colours are lightened on dark tiles, and left alone in the light look", () => {
  root.dataset.look = "dark";
  for (const c of ["#011B33", "#BC2229", "#000000", "#1B6146", "#0000FF"]) expect(contrast(seen(c), "#3a2e48")).toBeGreaterThanOrEqual(4.5);
  expect(seen("#FFD54A")).toBe("#FFD54A");
  root.dataset.look = "light";
  expect(seen("#011B33")).toBe("#011B33");
});
