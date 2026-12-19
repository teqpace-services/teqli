import type { LiveNode, TeqliScene } from "./teqli.js";

export interface Paint { fill: string; stroke: string; text: string }
export function shapeSvg(node: any, doc?: any, paint?: Paint): string;
export function outlineSvg(node: any, attrs: string): string;
export function restTransform(node: any): string;
export function liveTransform(v: LiveNode): string;
export function livePaint(v: LiveNode): Paint;
/** The fonts to try for some text, best first, as CSS. */
export function fontStack(text: string | undefined, own?: string): string;
export function clippers(nodes: any[], i: number): number[];
export function assetUrl(doc: any, id: unknown): string;
export function documentSvg(doc: any, scene?: TeqliScene): string;
export function loadFonts(doc: any): Promise<void>;
export class TeqliPlayer extends HTMLElement {
  readonly scene: TeqliScene | null;
  load(doc: string | object): Promise<void>;
  setInput(id: string, value: boolean | number): boolean;
  play(timeline: string): boolean;
  stop(timeline: string): boolean;
  wake(): void;
}
