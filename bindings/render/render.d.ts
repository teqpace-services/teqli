export interface Renderer {
  addFont(bytes: Uint8Array): boolean;
  render(svg: string, format: "png" | "jpg" | "pdf", options?: { scale?: number; quality?: number }): Uint8Array;
  pages(svgs: string[]): Uint8Array;
  setProfile(icc?: Uint8Array): void;
  print(sheet: { job: object; svg: string }): { file: Uint8Array; dots: number | null };
  outline(svg: string): string;
  inks(colours: string[]): InkLook[];
  free(): void;
}
/** The inks for a colour, 0 to 100, and what they look like on paper. */
export interface InkLook { color: string; cmyk: [number, number, number, number]; seen: string }
export const FALLBACK_FONTS: string[];
export function createRenderer(wasm: BufferSource, fonts?: Uint8Array[]): Promise<Renderer>;
export function documentFonts(doc: any): Uint8Array[];
