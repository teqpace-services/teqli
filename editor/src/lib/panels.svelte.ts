// Where each floating panel is, how big it is, and whether it's folded away.
// Remembered on this device.
export type PanelId = "drawer" | "look" | "past" | "notes" | "time";
export type Spot = "left" | "right" | "bottom" | "free";
export interface Place {
  at: Spot;
  /** Only for one left free on the canvas. */
  x: number; y: number;
  w: number;
  /** 0 is as tall as what's in it. */
  h: number;
  folded: boolean;
  /** Which comes first when two share a side. */
  order: number;
}

const KEY = "teqli.panels";
/** From the edge of the canvas, between two panels, and where they start, under the name and the Play button. */
export const EDGE = 14, GAP = 12, TOP = 82, FOOT = 80;
const usual = (): Record<PanelId, Place> => ({
  drawer: { at: "left", x: 0, y: 0, w: 254, h: 0, folded: false, order: 0 },
  look: { at: "right", x: 0, y: 0, w: 318, h: 0, folded: false, order: 1 },
  past: { at: "right", x: 0, y: 0, w: 318, h: 0, folded: false, order: 1 },
  notes: { at: "right", x: 0, y: 0, w: 318, h: 0, folded: false, order: 1 },
  time: { at: "bottom", x: 0, y: 0, w: 900, h: 262, folded: false, order: 2 },
});
export const LEAST = { w: 230, h: 150 }, MOST = { w: 480, h: 1200 };

class Panels {
  places = $state(usual());
  /** The one being dragged, and the side it would land on. */
  moving = $state<{ id: PanelId; to: Spot } | null>(null);
  /** The canvas they float over. */
  area = $state({ width: 0, height: 0 });
  /** On a phone they come up from the bottom, one at a time. */
  phone = $state(false);

  constructor() {
    try {
      const kept = JSON.parse(localStorage.getItem(KEY) ?? "{}");
      for (const id of Object.keys(this.places) as PanelId[]) Object.assign(this.places[id], kept[id]);
    } catch { /* the usual places */ }
  }
  #save() { try { localStorage.setItem(KEY, JSON.stringify(this.places)); } catch { /* just not remembered */ } }

  set(id: PanelId, patch: Partial<Place>) { Object.assign(this.places[id], patch); this.#save(); }
  fold(id: PanelId, folded = true) { this.set(id, { folded }); }
  reset() { this.places = usual(); this.#save(); }
  get changed() { return JSON.stringify(this.places) !== JSON.stringify(usual()); }

  /** Put one on a side: above or below what is there already. */
  dock(id: PanelId, at: "left" | "right" | "bottom", first = false) {
    const orders = Object.entries(this.places).filter(([k, p]) => k !== id && p.at === at).map(([, p]) => p.order);
    this.set(id, { at, order: orders.length ? (first ? Math.min(...orders) - 1 : Math.max(...orders) + 1) : 0 });
  }
  /** Keep one that is left free where it can be reached. */
  within(x: number, y: number, w: number) {
    return { x: Math.round(Math.max(60 - w, Math.min(this.area.width - 60, x))), y: Math.round(Math.max(EDGE, Math.min(this.area.height - 60, y))) };
  }
}
export const panels = new Panels();
