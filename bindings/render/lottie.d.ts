import type { TeqliScene } from "../web/teqli.js";
import type { Renderer } from "./render.js";
export function toLottie(doc: any, scene: TeqliScene, renderer: Renderer, options?: { seconds?: number; fps?: number; timeline?: string }): { animation: any; lost: string[] };
export function dotLottie(animation: any): Uint8Array;
