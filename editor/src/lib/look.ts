import { createSubscriber } from "svelte/reactivity";
import { hex2 } from "./colours";
import { contrast } from "./looks";

/** Dark, light, or whatever the device uses. Set on <html>, where app.css picks the colours. */
export type Look = "device" | "dark" | "light";
const KEY = "teqli.look";
const device = matchMedia("(prefers-color-scheme: light)");

export function look(): Look {
  try { const v = localStorage.getItem(KEY); if (v === "dark" || v === "light") return v; } catch { /* not kept */ }
  return "device";
}
export function wear(v: Look) {
  try { localStorage.setItem(KEY, v); } catch { /* not kept */ }
  dress(v);
}
export function dress(v = look()) {
  document.documentElement.dataset.look = v === "device" ? (device.matches ? "light" : "dark") : v;
}
device.addEventListener("change", () => dress());

const changes = createSubscriber((update) => {
  const eye = new MutationObserver(update);
  eye.observe(document.documentElement, { attributeFilter: ["data-look"] });
  return () => eye.disconnect();
});
const TILE = "#3a2e48"; // --tile in the dark look
/** A colour for a small drawing on a tile. In the dark look, dark colours are lightened until they show. Ink, nearly black, turns nearly white; others keep their hue. */
export function seen(hex: string): string {
  changes();
  if (document.documentElement.dataset.look !== "dark") return hex;
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255), top = Math.max(r, g, b), low = Math.min(r, g, b), ink = top < 0.35, enough = ink ? 9.5 : 4.5;
  if (contrast(hex, TILE) >= enough) return hex;
  const l = (top + low) / 2, full = 1 - Math.abs(2 * l - 1), s = full ? ((top - low) / full) * (ink ? 0.4 : 1) : 0;
  for (let to = l; to < 1; to += 0.02) {
    // The same hue and strength, one step lighter.
    const c = (1 - Math.abs(2 * to - 1)) * s, at = (v: number) => hex2((to - c / 2 + (top === low ? 0 : ((v - low) / (top - low)) * c)) * 255);
    const out = `#${at(r)}${at(g)}${at(b)}`;
    if (contrast(out, TILE) >= enough) return out;
  }
  return "#ffffff";
}
