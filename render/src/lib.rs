//! Turns a design's SVG into a picture or a PDF. The SVG comes from
//! `documentSvg` in `bindings/web/player.js`, so every export matches the player.
//!
//! The C ABI at the end is what `bindings/render/render.js` calls. Like the
//! core's, it needs no generated glue.

mod pdf;
pub mod print;

use std::sync::Arc;

use resvg::tiny_skia::{Color, Pixmap, Transform};
use resvg::usvg::{fontdb, Options, Tree};

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Format {
    Png,
    Jpg,
    Pdf,
}

/// Pictures larger than this would need more memory than a browser tab has.
const MAX_SIDE: f32 = 16_384.0;

pub struct Renderer {
    fonts: Arc<fontdb::Database>,
}

impl Default for Renderer {
    fn default() -> Self {
        Self::new()
    }
}

impl Renderer {
    pub fn new() -> Self {
        let mut db = fontdb::Database::new();
        // What CSS names like `sans-serif` mean here: the font shipped with the exporter.
        db.set_sans_serif_family("Inter");
        db.set_serif_family("Inter");
        db.set_monospace_family("Inter");
        Renderer {
            fonts: Arc::new(db),
        }
    }

    /// Add a TrueType or OpenType file. Returns how many faces it had.
    pub fn add_font(&mut self, data: Vec<u8>) -> usize {
        let db = Arc::make_mut(&mut self.fonts);
        let before = db.len();
        db.load_font_data(data);
        db.len() - before
    }

    fn read(&self, svg: &str) -> Result<Tree, String> {
        let mut options = Options {
            fontdb: self.fonts.clone(),
            font_family: "Inter".into(),
            ..Options::default()
        };
        // Only pictures inside the document: never a file or an address.
        options.image_href_resolver.resolve_string = Box::new(|_, _| None);
        Tree::from_str(svg, &options).map_err(|e| e.to_string())
    }

    /// The same picture as plain SVG: text, shapes and clips all become paths.
    pub fn outline(&self, svg: &str) -> Result<String, String> {
        Ok(self
            .read(svg)?
            .to_string(&resvg::usvg::WriteOptions::default()))
    }

    /// A PDF/X file for a print shop. `svg` is the whole sheet, in points: see `print::sheet`.
    /// Also says at how many dots per inch, if it had to become one picture.
    pub fn print(
        &self,
        svg: &str,
        job: &print::Job,
        press: &print::Press,
    ) -> Result<(Vec<u8>, Option<f32>), String> {
        print::print(&self.read(svg)?, job, press)
    }

    /// One PDF with a page for each drawing, each its own size.
    pub fn pages(&self, svgs: &[&str]) -> Result<Vec<u8>, String> {
        let one = |svg: &&str| self.render(svg, Format::Pdf, 1.0, 90);
        pdf::Pdf::join(&svgs.iter().map(one).collect::<Result<Vec<_>, _>>()?)
    }

    pub fn render(
        &self,
        svg: &str,
        format: Format,
        scale: f32,
        quality: u8,
    ) -> Result<Vec<u8>, String> {
        let tree = self.read(svg)?;
        if format == Format::Pdf {
            return svg2pdf::to_pdf(
                &tree,
                svg2pdf::ConversionOptions::default(),
                svg2pdf::PageOptions::default(),
            )
            .map_err(|e| e.to_string());
        }

        let (w, h) = (tree.size().width() * scale, tree.size().height() * scale);
        // Written so that NaN is refused too.
        if !(w >= 1.0 && h >= 1.0 && w <= MAX_SIDE && h <= MAX_SIDE) {
            return Err(format!(
                "{w:.0} x {h:.0} pixels is not a size that can be made"
            ));
        }
        let (w, h) = (w.round() as u32, h.round() as u32);
        // Pictures shrunk a lot come out jagged, so those are drawn larger and averaged down.
        let finer = match u64::from(w) * u64::from(h) {
            _ if !svg.contains("<image") => 1,
            n if n <= 4_000_000 => 4,
            n if n <= 16_000_000 => 2,
            _ => 1,
        };
        let mut pixels = Pixmap::new(w * finer, h * finer).ok_or("that size is too large")?;
        if format == Format::Jpg {
            pixels.fill(Color::WHITE); // JPG can't be see-through
        }
        let k = scale * finer as f32;
        resvg::render(&tree, Transform::from_scale(k, k), &mut pixels.as_mut());
        if finer > 1 {
            pixels = averaged(&pixels, finer).ok_or("that size is too large")?;
        }
        match format {
            Format::Png => pixels.encode_png().map_err(|e| e.to_string()),
            _ => {
                let mut out = Vec::new();
                let rgb: Vec<u8> = pixels
                    .data()
                    .as_chunks::<4>()
                    .0
                    .iter()
                    .flat_map(|p| [p[0], p[1], p[2]])
                    .collect();
                jpeg_encoder::Encoder::new(&mut out, quality.clamp(1, 100))
                    .encode(
                        &rgb,
                        pixels.width() as u16,
                        pixels.height() as u16,
                        jpeg_encoder::ColorType::Rgb,
                    )
                    .map_err(|e| e.to_string())?;
                Ok(out)
            }
        }
    }
}

/// A picture `by` times smaller, each pixel the mean of the ones it replaces.
fn averaged(from: &Pixmap, by: u32) -> Option<Pixmap> {
    let mut to = Pixmap::new(from.width() / by, from.height() / by)?;
    let (width, row, n) = (to.width() as usize, from.width() as usize * 4, by as usize);
    let source = from.data();
    for (i, out) in to.data_mut().as_chunks_mut::<4>().0.iter_mut().enumerate() {
        let (x, y) = (i % width * n * 4, i / width * n);
        for (c, v) in out.iter_mut().enumerate() {
            let sum: u32 = (0..n)
                .flat_map(|dy| (0..n).map(move |dx| (y + dy) * row + x + dx * 4 + c))
                .map(|at| u32::from(source[at]))
                .sum();
            *v = ((sum + by * by / 2) / (by * by)) as u8;
        }
    }
    Some(to)
}

/// The C ABI. One handle holds the fonts and the last result.
pub mod abi {
    use super::*;

    pub struct Handle {
        renderer: Renderer,
        press: Option<print::Press>,
        out: Vec<u8>,
    }

    impl Handle {
        fn press(&mut self) -> Result<&print::Press, String> {
            if self.press.is_none() {
                self.press = Some(print::Press::new(None)?);
            }
            self.press.as_ref().ok_or_else(String::new)
        }
    }

    #[no_mangle]
    pub extern "C" fn teqli_render_alloc(len: usize) -> *mut u8 {
        Box::into_raw(vec![0u8; len].into_boxed_slice()) as *mut u8
    }

    /// # Safety
    /// `ptr` and `len` must come from `teqli_render_alloc`, once.
    #[no_mangle]
    pub unsafe extern "C" fn teqli_render_dealloc(ptr: *mut u8, len: usize) {
        drop(Box::from_raw(std::ptr::slice_from_raw_parts_mut(ptr, len)));
    }

    #[no_mangle]
    pub extern "C" fn teqli_render_new() -> *mut Handle {
        Box::into_raw(Box::new(Handle {
            renderer: Renderer::new(),
            press: None,
            out: Vec::new(),
        }))
    }

    /// # Safety
    /// `h` must come from `teqli_render_new`, and not be used again.
    #[no_mangle]
    pub unsafe extern "C" fn teqli_render_free(h: *mut Handle) {
        drop(Box::from_raw(h));
    }

    /// # Safety
    /// `h` must be live and `ptr` must point to `len` readable bytes.
    #[no_mangle]
    pub unsafe extern "C" fn teqli_render_add_font(
        h: *mut Handle,
        ptr: *const u8,
        len: usize,
    ) -> u32 {
        let data = std::slice::from_raw_parts(ptr, len).to_vec();
        (*h).renderer.add_font(data) as u32
    }

    /// `format`: 0 PNG, 1 JPG, 2 PDF. Returns 1 if it worked. Either way the
    /// output functions then give the file, or the reason it failed.
    ///
    /// # Safety
    /// `h` must be live and `ptr` must point to `len` readable bytes.
    #[no_mangle]
    pub unsafe extern "C" fn teqli_render_run(
        h: *mut Handle,
        ptr: *const u8,
        len: usize,
        format: u32,
        scale: f32,
        quality: u32,
    ) -> u32 {
        let h = &mut *h;
        let format = match format {
            0 => Format::Png,
            1 => Format::Jpg,
            _ => Format::Pdf,
        };
        let result = std::str::from_utf8(std::slice::from_raw_parts(ptr, len))
            .map_err(|e| e.to_string())
            .and_then(|svg| {
                h.renderer
                    .render(svg, format, scale, quality.min(100) as u8)
            });
        let ok = result.is_ok() as u32;
        h.out = result.unwrap_or_else(String::into_bytes);
        ok
    }

    /// One PDF from many drawings, with a zero byte between them.
    ///
    /// # Safety
    /// `h` must be live and `ptr` must point to `len` readable bytes.
    #[no_mangle]
    pub unsafe extern "C" fn teqli_render_pages(h: *mut Handle, ptr: *const u8, len: usize) -> u32 {
        let h = &mut *h;
        let text = std::str::from_utf8(std::slice::from_raw_parts(ptr, len));
        let result = text
            .map_err(|e| e.to_string())
            .and_then(|t| h.renderer.pages(&t.split('\0').collect::<Vec<_>>()));
        let ok = result.is_ok() as u32;
        h.out = result.unwrap_or_else(String::into_bytes);
        ok
    }

    /// Use a print shop's own colour profile, an ICC file, or with `len` 0 go back to coated paper.
    /// Returns 1 if it worked; if not, the output functions say why.
    ///
    /// # Safety
    /// `h` must be live and `ptr` must point to `len` readable bytes.
    #[no_mangle]
    pub unsafe extern "C" fn teqli_render_set_profile(
        h: *mut Handle,
        ptr: *const u8,
        len: usize,
    ) -> u32 {
        let h = &mut *h;
        let own = (len > 0).then(|| std::slice::from_raw_parts(ptr, len));
        match print::Press::new(own) {
            Ok(p) => h.press = Some(p),
            Err(e) => {
                h.out = e.into_bytes();
                return 0;
            }
        }
        1
    }

    /// Make a PDF/X. `job` is `print::Job` as JSON, then a zero byte, then the SVG. Returns 0 if it
    /// failed, 1 if it worked, or the dots per inch if it had to become one picture.
    ///
    /// # Safety
    /// `h` must be live and `ptr` must point to `len` readable bytes.
    #[no_mangle]
    pub unsafe extern "C" fn teqli_render_print(h: *mut Handle, ptr: *const u8, len: usize) -> u32 {
        let h = &mut *h;
        let text = std::str::from_utf8(std::slice::from_raw_parts(ptr, len));
        let result = text.map_err(|e| e.to_string()).and_then(|t| {
            let (job, svg) = t.split_once('\0').ok_or("no drawing")?;
            let job = serde_json::from_str(job).map_err(|e| e.to_string())?;
            h.press()?;
            let press = h.press.as_ref().ok_or("no profile")?;
            h.renderer.print(svg, &job, press)
        });
        let (code, out) = match result {
            Ok((out, dots)) => (dots.map_or(1, |d| (d.round() as u32).max(2)), out),
            Err(e) => (0, e.into_bytes()),
        };
        h.out = out;
        code
    }

    /// An SVG as plain paths, as SVG again. Returns 1 if it worked; otherwise the result is why not.
    ///
    /// # Safety
    /// `h` must be live and `ptr` must point to `len` readable bytes.
    #[no_mangle]
    pub unsafe extern "C" fn teqli_render_outline(
        h: *mut Handle,
        ptr: *const u8,
        len: usize,
    ) -> u32 {
        let h = &mut *h;
        let text = std::str::from_utf8(std::slice::from_raw_parts(ptr, len));
        let result = text
            .map_err(|e| e.to_string())
            .and_then(|t| h.renderer.outline(t));
        let ok = result.is_ok() as u32;
        h.out = result.unwrap_or_else(|e| e).into_bytes();
        ok
    }

    /// For colours as RGB bytes: the inks, 0 to 100, and how those look on a screen, as 7 bytes each.
    ///
    /// # Safety
    /// `h` must be live and `ptr` must point to `len` readable bytes.
    #[no_mangle]
    pub unsafe extern "C" fn teqli_render_inks(h: *mut Handle, ptr: *const u8, len: usize) -> u32 {
        let h = &mut *h;
        let colours = std::slice::from_raw_parts(ptr, len);
        let Ok(press) = h.press() else { return 0 };
        h.out = colours
            .as_chunks::<3>()
            .0
            .iter()
            .flat_map(|c| {
                let ink = press.ink(c.map(|v| f32::from(v) / 255.0));
                let seen = press.proof(ink).map(|v| (v * 255.0).round() as u8);
                let ink = ink.map(|v| (v * 100.0).round() as u8);
                ink.into_iter().chain(seen).collect::<Vec<_>>()
            })
            .collect();
        1
    }

    /// # Safety
    /// `h` must be live. The bytes stay valid until the next run or free.
    #[no_mangle]
    pub unsafe extern "C" fn teqli_render_out_ptr(h: *const Handle) -> *const u8 {
        let h = &*h;
        h.out.as_ptr()
    }

    /// # Safety
    /// `h` must be live.
    #[no_mangle]
    pub unsafe extern "C" fn teqli_render_out_len(h: *const Handle) -> usize {
        let h = &*h;
        h.out.len()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const SVG: &str = r##"<svg xmlns="http://www.w3.org/2000/svg" width="40" height="20" viewBox="0 0 40 20"><rect width="20" height="20" fill="#ff0000"/><text x="10" y="15" font-family="Nope, sans-serif" font-size="12">A&#7885;&#769;</text></svg>"##;

    fn with_font() -> Renderer {
        let mut r = Renderer::new();
        let font = std::fs::read(concat!(
            env!("CARGO_MANIFEST_DIR"),
            "/../bindings/render/fonts/Inter-400.ttf"
        ))
        .unwrap();
        assert_eq!(r.add_font(font), 1);
        r
    }

    #[test]
    fn makes_each_kind_of_file() {
        let r = with_font();
        let png = r.render(SVG, Format::Png, 2.0, 90).unwrap();
        assert_eq!(&png[1..4], b"PNG");
        assert_eq!(&png[16..24], &[0, 0, 0, 80, 0, 0, 0, 40]);
        assert_eq!(
            &r.render(SVG, Format::Jpg, 1.0, 90).unwrap()[..3],
            &[0xff, 0xd8, 0xff]
        );
        let pdf = r.render(SVG, Format::Pdf, 1.0, 90).unwrap();
        assert!(pdf.starts_with(b"%PDF"));
        assert!(
            String::from_utf8_lossy(&pdf).contains("/FontFile"),
            "text stays text"
        );
    }

    #[test]
    fn refuses_nonsense_and_never_opens_files() {
        let r = Renderer::new();
        assert!(r.render("<p>", Format::Png, 1.0, 90).is_err());
        assert!(r.render(SVG, Format::Png, 9999.0, 90).is_err());
        assert!(r.render(SVG, Format::Png, f32::NAN, 90).is_err());
        let link = SVG.replace(
            "<rect",
            r#"<image href="/etc/hosts" width="9" height="9"/><rect"#,
        );
        assert!(r.render(&link, Format::Png, 1.0, 90).is_ok());
    }

    fn job(flat: bool) -> print::Job {
        serde_json::from_str(&format!(r##"{{"width":90,"height":50,"bleed":3,"marks":7,"flat":{flat},"title":"Ọjà & co","date":"2026-12-19T05:00:00Z","id":"0123456789abcdef0123456789abcdef","inks":[{{"color":"#BC2229","cmyk":[0,95,85,10],"spot":"PANTONE 186 C"}}]}}"##)).unwrap()
    }
    fn sheet(inside: &str) -> String {
        let (w, h, _) = print::sheet(&job(false));
        format!(
            r#"<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}">{inside}</svg>"#
        )
    }
    /// Every stream in a file, unpacked, with the plain parts.
    fn all(pdf: &[u8]) -> String {
        let p = crate::pdf::Pdf::read(pdf).unwrap();
        p.items
            .values()
            .map(|i| {
                format!(
                    "{:?} {}\n",
                    i.obj,
                    i.unpacked()
                        .map(|d| String::from_utf8_lossy(&d).into_owned())
                        .unwrap_or_default()
                )
            })
            .collect()
    }

    #[test]
    fn many_drawings_make_one_file() {
        let wide = SVG.replace(r#"width="40""#, r#"width="80""#);
        let file = with_font().pages(&[SVG, &wide, SVG]).unwrap();
        let p = crate::pdf::Pdf::read(&file).unwrap();
        let of = |kind| {
            p.items
                .values()
                .filter(|i| i.dict().name("Type") == Some(kind))
                .count()
        };
        assert_eq!((of("Page"), of("Pages"), of("Catalog")), (3, 1, 1));
        assert!(all(&file).contains("Count\", Raw(\"3\")"));
    }

    #[test]
    fn a_print_file_has_inks_boxes_and_marks() {
        let press = print::Press::new(None).unwrap();
        let svg = sheet(
            r##"<defs><linearGradient id="g"><stop offset="0" stop-color="#FF0000"/><stop offset="0.5" stop-color="#FFD400"/><stop offset="1" stop-color="#0B7A89"/></linearGradient></defs><rect width="99" height="99" fill="#BC2229"/><rect width="50" height="50" fill="url(#g)"/><text x="20" y="60" font-family="Inter" fill="#000000">Ready</text>"##,
        );
        let (pdf, dots) = with_font().print(&svg, &job(false), &press).unwrap();
        assert!(pdf.starts_with(b"%PDF-1.6") && dots.is_none());
        let t = all(&pdf);
        for want in [
            "PDF/X-4",
            "TrimBox",
            "BleedBox",
            "GTS_PDFX",
            "PANTONE 186 C",
            "/TqSpot0 cs 1 scn",
            "/TqAll CS",
            "0 0 0 1 k",
        ] {
            assert!(t.contains(want), "no {want}");
        }
        for never in ["DeviceRGB", " rg\n", "ICCBased"] {
            assert!(!t.contains(never), "{never} is left");
        }
    }

    #[test]
    fn the_older_kind_is_flat() {
        let press = print::Press::new(None).unwrap();
        let solid = sheet(r##"<rect width="99" height="99" fill="#123456"/>"##);
        let (pdf, dots) = with_font().print(&solid, &job(true), &press).unwrap();
        assert!(dots.is_none() && pdf.starts_with(b"%PDF-1.4"));
        assert!(!all(&pdf).contains("Transparency"));
        let see_through = solid.replace("fill=", r#"opacity="0.5" fill="#);
        let (pdf, dots) = with_font().print(&see_through, &job(true), &press).unwrap();
        assert_eq!(dots.map(f32::round), Some(300.0));
        assert!(!all(&pdf).contains("SMask") && all(&pdf).contains("PDF/X-1a:2003"));
    }

    #[test]
    fn inks_are_sensible() {
        let press = print::Press::new(None).unwrap();
        assert_eq!(press.ink([0.0; 3]), [0.0, 0.0, 0.0, 1.0]);
        assert_eq!(press.ink([1.0; 3]), [0.0; 4]);
        let red = [188.0 / 255.0, 34.0 / 255.0, 41.0 / 255.0];
        let i = press.ink(red);
        assert!(i[0] < 0.15 && i[1] > 0.85 && i[2] > 0.75, "{i:?}");
        for (a, b) in press.proof(i).iter().zip(red) {
            assert!((a - b).abs() < 0.03, "{:?}", press.proof(i));
        }
        assert!(print::Press::new(Some(b"not a profile")).is_err());
    }
}
