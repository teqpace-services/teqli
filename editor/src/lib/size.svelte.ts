// How big the editor's own bars, panels, words and buttons are. Never the design itself.
// Everything in the editor's styles is measured in rem, so one font size on <html> sizes it all.
// Remembered on this device.

export type Size = "small" | "standard" | "large" | "largest";
/** Each with its name and how big it is next to the largest. Standard is about the size of Figma. */
export const SIZES: [Size, string, number][] = [
  ["small", "Small", 0.7],
  ["standard", "Standard", 0.78],
  ["large", "Large", 0.88],
  ["largest", "Largest", 1],
];
const KEY = "teqli.size";
/** Fingers need more room than a mouse: a touch screen starts at the largest. */
const usual = (): Size => (matchMedia("(pointer: coarse)").matches ? "largest" : "standard");

function kept(): Size {
  try { const v = localStorage.getItem(KEY); if (SIZES.some(([id]) => id === v)) return v as Size; } catch { /* not kept */ }
  return usual();
}

class Sizing {
  now = $state<Size>(kept());
  /** Multiply a size made for the largest by this. */
  get scale() { return SIZES.find(([id]) => id === this.now)![2]; }
  get name() { return SIZES.find(([id]) => id === this.now)![1]; }
  set(v: Size) {
    this.now = v;
    try { localStorage.setItem(KEY, v); } catch { /* just not remembered */ }
    this.wear();
  }
  /** One rem is 16px at the largest. */
  wear() { document.documentElement.style.fontSize = `${16 * this.scale}px`; }
}
export const size = new Sizing();
