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
/** The document with its tokens' light or dark values put in. */
export function themed<T>(doc: T, theme: "light" | "dark"): T;
export function clippers(nodes: any[], i: number): number[];
export function assetUrl(doc: any, id: unknown): string;
export function documentSvg(doc: any, scene?: TeqliScene): string;
export function loadFonts(doc: any): Promise<void>;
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
  /** Go to another screen of the project. Each arrival sends a "screen" event: { id, name, width, height, first }. */
  open(id: string, link?: { how?: "slide" | "rise" | "fade" | "grow" | "none"; time?: number; reverse?: false }): Promise<boolean>;
  back(): Promise<boolean>;
  setInput(id: string, value: boolean | number): boolean;
  play(timeline: string): boolean;
  stop(timeline: string): boolean;
  wake(): void;
}
