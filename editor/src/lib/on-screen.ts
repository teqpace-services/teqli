// Where things on the design's screens are in the window, for what is drawn over the canvas.
import { editor } from "./editor.svelte";
import { panels } from "./panels.svelte";
import { rectOf } from "./project";

/** A screen, measured from the one being worked on. Nothing when it isn't in view. */
export const spot = (screen: string) => { const p = editor.part(screen), here = rectOf(editor.doc); if (!p || (panels.phone && screen !== editor.at)) return null; const r = rectOf(p); return !editor.many ? { ...r, x: 0, y: 0 } : editor.screens.some((s) => s.board.id === screen) ? { ...r, x: r.x - here.x, y: r.y - here.y } : null; };
export const onScreen = (x: number, y: number): [number, number] => [x * editor.zoom + editor.pan.x, y * editor.zoom + editor.pan.y];
