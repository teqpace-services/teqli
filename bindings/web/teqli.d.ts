export interface LiveNode {
  x: number; y: number; scaleX: number; scaleY: number; rotation: number;
  lookX: number; lookY: number; blink: number; interest: number; awake: number;
  opacity: number; fill: number[]; stroke: number[]; textColor: number[];
  /** How much of the words show, 0 to 1. */
  write: number;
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
  /** The press ended: lets go of what was dragged. Call it once for every pointerDown. */
  pointerUp(x: number, y: number): string[];
  /** The node a press here would pick up, or -1. */
  draggableAt(x: number, y: number): number;
  /** The node being dragged, or -1. A frame while a finger scrolls it. */
  readonly dragged: number;
  /** Scroll what is under (x, y) by a wheel's movement. Returns whether anything moved. */
  scrollBy(x: number, y: number, dx: number, dy: number): boolean;
  /** How far a frame has scrolled, or the screen with no id. Undefined when it doesn't scroll. */
  scrolled(id?: string): number | undefined;
  /** Whether a finger is scrolling something now. */
  readonly scrolling: boolean;
  /** Whether a node has faded out, so it can't be pressed. */
  hidden(i: number): boolean;
  /** An input's value now (booleans as 0 or 1), or undefined if there is no such input. */
  input(id: string): number | undefined;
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
