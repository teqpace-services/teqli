export interface LiveNode {
  x: number; y: number; scaleX: number; scaleY: number; rotation: number;
  lookX: number; lookY: number; blink: number; interest: number; awake: number;
  opacity: number; fill: number[]; stroke: number[]; textColor: number[];
}
export interface Personality {
  energy: number; curiosity: number; shyness: number; playfulness: number; calm: number;
}
export interface LoopStats { frames: number; stepMs: number; asleep: boolean }

export function loadTeqli(wasmUrl?: string | URL | Uint8Array): Promise<Teqli>;
export class Teqli {
  load(json: string): TeqliScene;
}
export class TeqliScene {
  readonly doc: any;
  readonly count: number;
  step(dt: number): boolean;
  setPointer(x: number, y: number, present?: boolean): void;
  pointerDown(x: number, y: number): string[];
  events(): string[];
  setInput(id: string, value: boolean | number): boolean;
  play(timeline: string): boolean;
  stop(timeline: string): boolean;
  seek(timeline: string, seconds: number): boolean;
  advance(steps: number): void;
  nodeIndex(id: string): number;
  node(i: number): LiveNode;
  state(i: number): string;
  personality(i: number): Personality;
  /** How excited, bored and tired a layer is, 0 to 1 each. */
  mood(i: number): { excited: number; bored: number; tired: number };
  setPersonality(i: number, p: Personality): void;
  setPreset(i: number, name: string): boolean;
  free(): void;
}
export function runLoop(scene: TeqliScene, draw: (stats: LoopStats) => void): { wake(): void; stats: LoopStats };
export function boardPoint(canvas: HTMLCanvasElement, board: { width: number; height: number }, e: MouseEvent): [number, number];
export function setupCanvas(canvas: HTMLCanvasElement, board: { width: number; height: number }, onResize?: () => void): CanvasRenderingContext2D;
