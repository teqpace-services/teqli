export interface Renderer {
  addFont(bytes: Uint8Array): boolean;
  render(svg: string, format: "png" | "jpg" | "pdf", options?: { scale?: number; quality?: number }): Uint8Array;
  free(): void;
}
export const FALLBACK_FONTS: string[];
export function createRenderer(wasm: BufferSource, fonts?: Uint8Array[]): Promise<Renderer>;
export function documentFonts(doc: any): Uint8Array[];
