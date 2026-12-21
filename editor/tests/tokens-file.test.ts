import { expect, test } from "vitest";
import { bringIn, fromTokensFile, readColor, toTokensFile } from "../src/lib/tokens-file";
import { resolved, TEQLI, type Sheet } from "../src/lib/style";

const sheet = (): Sheet => ({ style: structuredClone(TEQLI), tokens: resolved(TEQLI, []) });

test("colours are read however they are written", () => {
  expect(readColor("#abc")).toBe("#AABBCC");
  expect(readColor("#3355FFff")).toBe("#3355FF");
  expect(readColor("rgba(255, 0, 0, 0.5)")).toBe("#FF000080");
  expect(readColor("rgb(0 128 255)")).toBe("#0080FF");
  expect(readColor({ colorSpace: "srgb", components: [1, 0, 0], alpha: 1 })).toBe("#FF0000");
  expect(readColor({ colorSpace: "srgb", components: [0, 0, 0], alpha: 0.25, hex: "#000000" })).toBe("#00000040");
  expect(readColor("blue")).toBeNull();
});

test("a W3C tokens file comes in, with groups, types, references and the dark look", () => {
  const file = {
    brand: {
      $type: "color",
      blue: { $value: "#1E5EFF", $extensions: { "com.teqli": { dark: "#7FA2FF" } } },
      action: { $value: "{brand.blue}" },
    },
    space: { $type: "dimension", small: { $value: "8px" }, big: { $value: "1.5rem" } },
    speed: { quick: { $type: "duration", $value: "0.2s" } },
    heading: { $type: "typography", $value: { fontFamily: ["Inter", "sans-serif"], fontSize: "32px", fontWeight: "bold", lineHeight: 1.2, letterSpacing: "-0.5px" } },
    lift: { $type: "shadow", $value: { color: "#0000001A", offsetX: "0px", offsetY: "4px", blur: "12px", spread: "0px" } },
    curve: { $type: "cubicBezier", $value: [0.2, 0, 0, 1] },
  };
  const { tokens, left } = fromTokensFile(JSON.stringify(file));
  const by = Object.fromEntries(tokens.map((t) => [t.name, t]));
  expect(by["brand/blue"]).toMatchObject({ type: "color", value: "#1E5EFF", dark: "#7FA2FF" });
  expect(by["brand/action"]).toMatchObject({ type: "color", value: "#1E5EFF", to: "brand/blue" });
  expect(by["space/big"]).toMatchObject({ type: "number", value: 24 });
  expect(by["speed/quick"]).toMatchObject({ type: "number", value: 200 });
  expect(by["heading"].value).toEqual({ font: "Inter", fontSize: 32, fontWeight: 700, lineHeight: 1.2, letterSpacing: -0.5 });
  expect(by["lift"].value).toEqual({ x: 0, y: 4, blur: 12, color: "#0000001A" });
  expect(left).toEqual(["cubicBezier"]);
});

test("Figma's variables come in with their light and dark modes", () => {
  // As Figma's own export, and Tokens Studio, write a collection with two modes.
  const file = { Light: { Surface: { $type: "color", $value: "#FFFFFF" }, Ink: { $type: "color", $value: "#111111" } }, Dark: { Surface: { $type: "color", $value: "#101014" }, Ink: { $type: "color", $value: "#EEEEEE" } } };
  const { tokens } = fromTokensFile(JSON.stringify(file));
  expect(tokens).toEqual([{ name: "Surface", type: "color", value: "#FFFFFF", dark: "#101014" }, { name: "Ink", type: "color", value: "#111111", dark: "#EEEEEE" }]);
  // Tokens Studio's older form, with value and type and no dollar signs.
  expect(fromTokensFile(JSON.stringify({ radius: { card: { value: "12", type: "borderRadius" } } })).tokens).toEqual([{ name: "radius/card", type: "number", value: 12 }]);
});

test("what comes in takes the style's own names, and adds the rest", () => {
  const s = sheet(), reading = fromTokensFile(JSON.stringify({ Palette: { Primary: { "500": { $type: "color", $value: "#FF0066" } } }, Brand: { $type: "color", Pink: { $value: "#FF0066" }, Button: { $value: "{Brand.Pink}" } } }));
  const { sheet: after, added, changed } = bringIn(s, reading);
  expect([added, changed]).toEqual([2, 1]);
  const named = (n: string) => after.tokens.find((t) => t.name === n)!;
  expect(named("Palette/Primary/500")).toMatchObject({ value: "#FF0066", own: true });
  expect(named("Brand/Button")).toMatchObject({ of: named("Brand/Pink").id, value: "#FF0066" });
  expect(after.tokens.length).toBe(s.tokens.length + 2);
});

test("a style goes out and comes back the same", () => {
  const s = sheet(), file = toTokensFile(s.tokens, "Mine") as Record<string, any>;
  expect(file.Palette.Primary["500"]).toEqual({ $type: "color", $value: s.tokens.find((t) => t.id === "primary-500")!.value });
  expect(file.Action.Normal.$value).toBe("{Palette.Primary.500}");
  expect(file.Space["16"]).toEqual({ $type: "dimension", $value: "16px" });
  const back = fromTokensFile(JSON.stringify(file)), { sheet: again, added, changed } = bringIn(s, back);
  expect([added, changed]).toEqual([0, 0]);
  for (const t of s.tokens) {
    const u = again.tokens.find((x) => x.id === t.id)!;
    expect([u.value, u.dark ?? null, u.of, !!u.own], t.name).toEqual([t.value, t.dark ?? null, t.of, !!t.own]);
  }
});

test("files that aren't tokens are refused in plain words", () => {
  expect(() => fromTokensFile("not json")).toThrow("it isn't JSON");
  expect(() => fromTokensFile("{}")).toThrow("No names were found");
});
