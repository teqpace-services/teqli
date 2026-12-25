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
  const result = () => new Uint8Array(x.memory.buffer, x.teqli_render_out_ptr(handle), x.teqli_render_out_len(handle)).slice();
  fonts.forEach(addFont);
  return {
    addFont,
    /** @returns {Uint8Array} the file */
    render(svg, format, { scale = 1, quality = 90 } = {}) {
      if (!(format in FORMATS)) throw new Error(`Can't make a ${format} file.`);
      const ok = withBytes(new TextEncoder().encode(svg), (p, n) => x.teqli_render_run(handle, p, n, FORMATS[format], scale, quality));
      const out = result();
      if (!ok) throw new Error(new TextDecoder().decode(out));
      return out;
    },
    /** One PDF with a page for each drawing, each its own size. */
    pages(svgs) {
      const ok = withBytes(new TextEncoder().encode(svgs.join("\0")), (p, n) => x.teqli_render_pages(handle, p, n)), out = result();
      if (!ok) throw new Error(new TextDecoder().decode(out));
      return out;
    },
    /** Use a print shop's own colour profile, the bytes of an ICC file, or with nothing go back to coated paper. */
    setProfile(icc = new Uint8Array(0)) {
      if (!withBytes(icc, (p, n) => x.teqli_render_set_profile(handle, p, n))) throw new Error(new TextDecoder().decode(result()));
    },
    /**
     * A PDF/X file for a print shop, from `printSheet` in print.js.
     * @returns {{ file: Uint8Array, dots: number | null }} dots an inch, if it had to become one picture
     */
    print({ job, svg }) {
      const code = withBytes(new TextEncoder().encode(`${JSON.stringify(job)}\0${svg}`), (p, n) => x.teqli_render_print(handle, p, n));
      if (!code) throw new Error(new TextDecoder().decode(result()));
      return { file: result(), dots: code > 1 ? code : null };
    },
    /** The same picture with its text as paths, as SVG. */
    outline(svg) {
      const ok = withBytes(new TextEncoder().encode(svg), (p, n) => x.teqli_render_outline(handle, p, n)), out = new TextDecoder().decode(result());
      if (!ok) throw new Error(out);
      return out;
    },
    /** For colours as #RRGGBB: the inks, 0 to 100, and the colour those make on paper. */
    inks(colours) {
      const rgb = Uint8Array.from(colours.flatMap((c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16))));
      if (!withBytes(rgb, (p, n) => x.teqli_render_inks(handle, p, n))) throw new Error("The colours couldn't be worked out.");
      const out = result();
      return colours.map((color, i) => ({ color, cmyk: [...out.slice(i * 7, i * 7 + 4)], seen: "#" + [...out.slice(i * 7 + 4, i * 7 + 7)].map((v) => v.toString(16).padStart(2, "0")).join("").toUpperCase() }));
    },
    free: () => x.teqli_render_free(handle),
  };
}

/** A document's own fonts, as bytes. */
export const documentFonts = (doc) => (doc.fonts ?? []).map((f) => Uint8Array.from(atob(f.data), (c) => c.charCodeAt(0)));
