import type { LiveNode, TeqliScene } from "./teqli.js";

export function shapeSvg(node: any): string;
export function restTransform(node: any): string;
export function liveTransform(v: LiveNode): string;
export function documentSvg(doc: any): string;
export class TeqliPlayer extends HTMLElement {
  readonly scene: TeqliScene | null;
  load(doc: string | object): Promise<void>;
  setInput(id: string, value: boolean | number): boolean;
  wake(): void;
}
