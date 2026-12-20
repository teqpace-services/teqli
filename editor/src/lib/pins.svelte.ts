// Templates and icons someone asked to keep at the top.
const KEY = "teqli.pinned";
class Pins {
  list = $state<string[]>([]);
  constructor() { try { this.list = JSON.parse(localStorage.getItem(KEY) ?? "[]"); } catch { /* none */ } }
  has(id: string) { return this.list.includes(id); }
  turn(id: string) {
    this.list = this.has(id) ? this.list.filter((x) => x !== id) : [id, ...this.list];
    try { localStorage.setItem(KEY, JSON.stringify(this.list)); } catch { /* just not remembered */ }
  }
  /** Pinned ones first, the rest as they were. */
  first<T>(all: T[], id: (t: T) => string): T[] { return this.list.length ? [...all].sort((a, b) => +this.has(id(b)) - +this.has(id(a))) : all; }
}
export const pins = new Pins();
