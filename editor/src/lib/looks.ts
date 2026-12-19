// Ready-made picture looks, and how easily text can be read.
import type { Adjust } from "./model";

export const LOOKS: [string, Adjust | null][] = [
  ["None", null],
  ["Vivid", { contrast: 0.12, saturation: 0.35 }],
  ["Warm", { warmth: 0.6, saturation: 0.1, brightness: 0.04 }],
  ["Cool", { warmth: -0.6, contrast: 0.05 }],
  ["Faded", { contrast: -0.25, saturation: -0.3, brightness: 0.12 }],
  ["Mono", { saturation: -1, contrast: 0.1 }],
  ["Night", { exposure: -0.5, warmth: -0.5, saturation: -0.25 }],
  ["Navy", { duotone: ["#011B33", "#F6E7CF"] }],
  ["Ember", { duotone: ["#3B0A12", "#FFD9A0"] }],
];

const channel = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const light = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => channel(parseInt(hex.slice(i, i + 2), 16) / 255));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
/** The WCAG contrast of two colours, 1 to 21. */
export function contrast(a: string, b: string): number {
  const [x, y] = [light(a), light(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}
