import { expect, test } from "vitest";
import { sum } from "../src/lib/sum";

test("sums typed in a number field", () => {
  expect(sum("120*2")).toBe(240);
  expect(sum("(300 - 20) / 4")).toBe(70);
  expect(sum("50%", 80)).toBe(40);
  expect(sum("-12.5px")).toBe(-12.5);
  expect(sum("1,5")).toBe(1.5);
  for (const bad of ["", "abc", "2*", "(1+2", "1/0", "3 apples"]) expect(sum(bad)).toBeNull();
});
