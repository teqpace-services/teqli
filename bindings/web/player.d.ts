import type { LiveNode, TeqliScene } from "./teqli.js";

export interface Paint { fill: string; stroke: string; text: string }
export function shapeSvg(node: any, doc?: any, paint?: Paint): string;
export function outlineSvg(node: any, attrs: string): string;
export function imageBox(look: any, asset?: any): { x: number; y: number; width: number; height: number; how: string };
export function restTransform(node: any): string;
export function liveTransform(v: LiveNode): string;
export function livePaint(v: LiveNode): Paint;
/** The fonts to try for some text, best first, as CSS. */
export function fontStack(text: string | undefined, own?: string): string;
/** A node's blend mode as a style attribute, or "". */
export function blendStyle(look: any): string;
export const BLENDS: string[];
export function adjustMatrix(adjust: any): number[] | null;
export function curvePath(look: any): { d: string; bend: number } | null;
export function isRtl(text: string): boolean;
/** Ids of the nodes used as masks. They aren't drawn themselves. */
export function masks(nodes: any[]): Set<string>;
/** What a node with `counts` shows for an input's value. */
export function countText(counts: { input?: string; times?: number; before?: string; after?: string; places?: number }, value: number | undefined): string;
export type FieldKind = "text" | "email" | "password" | "number" | "amount" | "phone" | "search" | "date" | "code" | "long";
export interface Field {
  kind?: FieldKind; label?: string; hint?: string; hintColor?: string; value?: string; required?: boolean; wrong?: string;
  autofill?: boolean; max?: number; currency?: string; pattern?: string;
}
/** A field's value for what was typed: "25000" for "₦25,000". */
export function plainValue(field: Field, typed: unknown): string;
/** What a field shows for a value: "₦25,000" for "25000". */
export function shownValue(field: Field, value: string): string;
/** Whether a value is all right for its field. */
export function fieldFits(field: Field, value: string): boolean;
/** The document with its tokens' light or dark values put in. */
export function themed<T>(doc: T, theme: "light" | "dark"): T;
/** A buzz and a small sound, the way designs make them when `feel` is on. Phones that can't buzz from a page don't. */
export function feel(kind: "tap" | "tick" | "done" | "oops" | "firm", on?: { buzz?: boolean; sound?: boolean }): void;
export function clippers(nodes: any[], i: number): number[];
export function assetUrl(doc: any, id: unknown): string;
/** How a node looks with every input at its default. x and y are added to where it is; the rest are the values to draw with. */
export interface AtRest {
  x: number; y: number; rotation: number; scale: number; scaleX: number; scaleY: number; opacity: number;
  fill?: string; stroke?: string; textColor?: string; text?: string;
}
/** How a node looks before anything happens, or null when that is as it was designed. `inputs` are the document's. */
export function atRest(node: any, inputs?: { id: string; default?: boolean | number }[]): AtRest | null;
/** The design as a picture. Without a scene, nodes with `part` are drawn the way `atRest` says. */
export function documentSvg(doc: any, scene?: TeqliScene): string;
export function loadFonts(doc: any): Promise<void>;
/** The detail of a "teqli" event. `value` comes with a field's "changed" and "done". */
export interface TeqliEventDetail { node: string; event: string; value?: string }
export class TeqliPlayer extends HTMLElement {
  readonly theme: "light" | "dark";
  readonly scene: TeqliScene | null;
  /** The id of the screen of a project being shown, or null. */
  readonly screen: string | null;
  /** The size of what is shown: less than the whole board when it scrolls. */
  readonly size: { width: number; height: number; top: number } | null;
  /** The ids of the screens gone through to get here. */
  readonly trail: string[];
  /** How fast it runs: 1 is as designed. */
  speed: number;
  /** A project opens on its first screen, or on the one with the id `at`, and follows its links. */
  load(doc: string | object, at?: string): Promise<void>;
  /** Go to another screen of the project. Each arrival sends a "screen" event: { id, name, width, height, first, over }.
   *  With `over`, it is shown over this one, from that side; `back()` closes it. */
  open(id: string, link?: { how?: "slide" | "push" | "rise" | "fade" | "grow" | "move" | "none"; time?: number; reverse?: false; over?: "middle" | "top" | "bottom" | "left" | "right"; dim?: number; swap?: boolean; stay?: boolean }): Promise<boolean>;
  back(): Promise<boolean>;
  setInput(id: string, value: boolean | number): boolean;
  /** An input's value now, whether the app or the design set it. Booleans are 0 or 1. */
  input(id: string): number | undefined;
  /** What a field holds, by its node's id. Always text: an amount is plain digits, a date is "2026-12-31". */
  value(id: string): string | undefined;
  /** Put text into a field. Returns false if this screen has no such field. Sends no event. */
  setValue(id: string, value: string | number): boolean;
  /** What every field holds, by node id, screens already filled in included. */
  values(): Record<string, string>;
  /** Check every field that shows: marks the wrong ones, goes to the first, and returns whether all are fine. */
  check(): boolean;
  play(timeline: string): boolean;
  stop(timeline: string): boolean;
  wake(): void;
}
/** How many letters, or words with by "words", a text has to write in. */
export function writtenUnits(text: string | undefined, by?: string): number;
