// Makes PNG, JPG and PDF files from a design's SVG. Works in browsers and Node.
// MIT OR Apache-2.0. The Inter font in fonts/ is under the SIL Open Font License.

const FORMATS = { png: 0, jpg: 1, jpeg: 1, pdf: 2 };

/** The font files used for text whose own font isn't in the document. */
export const FALLBACK_FONTS = ["400", "500", "600", "700", "900"].map((w) => `fonts/Inter-${w}.ttf`);

/** @param wasm the bytes of render.wasm  @param fonts font files, as bytes */
export async function createRenderer(wasm, fonts = []) {
  const { instance } = await WebAssembly.instantiate(wasm, {});
  const x = instance.exports, handle = x.teqli_render_new();
  const withBytes = (bytes, f) => {
    const p = x.teqli_render_alloc(bytes.length);
    try {
      new Uint8Array(x.memory.buffer, p, bytes.length).set(bytes);
      return f(p, bytes.length);
    } finally { x.teqli_render_dealloc(p, bytes.length); }
  };
  const addFont = (bytes) => withBytes(bytes, (p, n) => x.teqli_render_add_font(handle, p, n)) > 0;
  fonts.forEach(addFont);
  return {
    addFont,
    /** @returns {Uint8Array} the file */
    render(svg, format, { scale = 1, quality = 90 } = {}) {
      if (!(format in FORMATS)) throw new Error(`Can't make a ${format} file.`);
      const ok = withBytes(new TextEncoder().encode(svg), (p, n) => x.teqli_render_run(handle, p, n, FORMATS[format], scale, quality));
      const out = new Uint8Array(x.memory.buffer, x.teqli_render_out_ptr(handle), x.teqli_render_out_len(handle)).slice();
      if (!ok) throw new Error(new TextDecoder().decode(out));
      return out;
    },
    free: () => x.teqli_render_free(handle),
  };
}

/** A document's own fonts, as bytes. */
export const documentFonts = (doc) => (doc.fonts ?? []).map((f) => Uint8Array.from(atob(f.data), (c) => c.charCodeAt(0)));
