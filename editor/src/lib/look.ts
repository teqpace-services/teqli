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
