import { expect, test } from "vitest";
import { asCommunityLibrary, COMMUNITY, problemsOf, type Piece } from "../src/lib/community";

test("there is something from the community", () => {
  expect(COMMUNITY.length).toBeGreaterThan(0);
});

// Every piece offered passes the same checks as Teqli's own library before a person looks at it.
for (const p of COMMUNITY) {
  test(`${p.id} can be listed`, () => {
    expect(problemsOf(p)).toEqual([]);
    expect(asCommunityLibrary(p).id).toBe(`community_${p.id}`);
  });
}

test("a piece without a maker or an open licence is held back", () => {
  const good = COMMUNITY[0], bad: Piece = { ...good, id: "Bad Name", about: { ...good.about, maker: " ", licence: "All rights reserved" } };
  const found = problemsOf(bad).join("\n");
  expect(found).toMatch(/small letters/);
  expect(found).toMatch(/needs its maker/);
  expect(found).toMatch(/licence "All rights reserved"/);
  expect(problemsOf({ ...good, doc: { ...good.doc, nodes: good.doc.nodes!.map((n) => ({ ...n, component: undefined })) } }).join()).toMatch(/no components/);
});
