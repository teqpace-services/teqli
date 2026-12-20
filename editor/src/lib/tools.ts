import type { IconName } from "./Icon.svelte";
import type { Tool } from "./editor.svelte";

export const TOOLS: Record<Tool, [name: string, key: string, icon: IconName]> = {
  select: ["Select", "V", "select"], hand: ["Hand, to move the view", "H", "hand"], frame: ["Frame", "F", "frame"],
  rect: ["Rectangle", "R", "rect"], ellipse: ["Ellipse", "O", "ellipse"], line: ["Line", "L", "line"], arrow: ["Arrow", "⇧L", "arrow"], polygon: ["Polygon", "Y", "polygon"], star: ["Star", "S", "star"],
  pen: ["Pen", "P", "pen"], text: ["Text", "T", "text"],
};
/** Tools that share one button. */
export const GROUPS: [string, Tool[]][] = [
  ["Select", ["select", "hand"]], ["Frame", ["frame"]], ["Shapes", ["rect", "ellipse", "line", "arrow", "polygon", "star"]], ["Pen", ["pen"]], ["Text", ["text"]],
];

const mac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);
/** "mod shift G" the way this computer writes it. */
export const keyText = (keys: string) => keys.split(" ").map((k) => (mac ? { mod: "⌘", shift: "⇧", alt: "⌥" }[k] ?? k : { mod: "Ctrl", shift: "Shift", alt: "Alt" }[k] ?? k)).join(mac ? "" : "+");
