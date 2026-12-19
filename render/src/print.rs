//! Files for a print shop: every colour in inks, the page's real size, bleed,
//! crop marks, and what PDF/X asks for.
//!
//! The PDF itself comes from `svg2pdf`, in screen colours. `to_inks` then walks
//! it and changes each colour, gradient and picture.

use std::collections::{BTreeSet, HashMap};

use moxcms::{ColorProfile, DataColorSpace, Layout, TransformOptions};
use resvg::tiny_skia::{Color, Pixmap, Transform};
use resvg::usvg::Tree;
use serde::Deserialize;

use crate::pdf::{number, Dict, Item, Obj, Pdf, Reader};

/// Coated paper, for when the print shop gave no profile of its own. See scripts/make-cmyk-profile.py.
const COATED: &[u8] = include_bytes!("../../bindings/render/icc/cmyk.icc");
const DPI: f32 = 300.0;
/// About a 70 x 70 cm picture at 300 dpi. Larger ones are made at fewer dots, so they fit in memory.
const MOST_DOTS: f32 = 70_000_000.0;
const MM: f32 = 72.0 / 25.4;

#[derive(Deserialize, Debug)]
pub struct Job {
    /// The finished page, in millimetres.
    pub width: f32,
    pub height: f32,
    pub bleed: f32,
    /// Room around the bleed for the marks, in millimetres. None means no marks.
    #[serde(default)]
    pub marks: Option<f32>,
    /// PDF/X-1a, for older presses: nothing see-through. Otherwise PDF/X-4.
    #[serde(default)]
    pub flat: bool,
    #[serde(default)]
    pub title: String,
    /// When it was made, as `2026-12-19T05:00:00Z`.
    pub date: String,
    /// 32 hexadecimal digits.
    pub id: String,
    #[serde(default)]
    pub inks: Vec<Ink>,
    /// Points in one unit of the drawing, so blurred parts get enough dots.
    #[serde(default = "one")]
    pub unit: f32,
}
fn one() -> f32 {
    1.0
}

/// Exactly what to print a colour with.
#[derive(Deserialize, Debug, Clone)]
pub struct Ink {
    /// `#RRGGBB`
    pub color: String,
    /// Cyan, magenta, yellow and black, 0 to 100.
    pub cmyk: [f32; 4],
    /// The name of a ready-mixed ink to use instead.
    #[serde(default)]
    pub spot: Option<String>,
}

/// Turns screen colours into inks, through a press's profile.
pub struct Press {
    inks: std::sync::Arc<dyn moxcms::TransformExecutor<f32> + Send + Sync>,
    pixels: std::sync::Arc<moxcms::Transform8BitExecutor>,
    proof: std::sync::Arc<dyn moxcms::TransformExecutor<f32> + Send + Sync>,
    profile: Vec<u8>,
    own: bool,
}

impl Press {
    /// `profile` is an ICC file for a CMYK press.
    pub fn new(profile: Option<&[u8]>) -> Result<Press, String> {
        let bytes = profile.unwrap_or(COATED);
        let bad = |_| {
            "That colour profile can't be used. It has to be a CMYK printer profile (.icc)."
                .to_string()
        };
        let cmyk = ColorProfile::new_from_slice(bytes).map_err(bad)?;
        if cmyk.color_space != DataColorSpace::Cmyk {
            return Err("That colour profile isn't for CMYK printing.".into());
        }
        let (rgb, o) = (ColorProfile::new_srgb(), TransformOptions::default());
        Ok(Press {
            inks: rgb
                .create_transform_f32(Layout::Rgb, &cmyk, Layout::Rgba, o)
                .map_err(bad)?,
            pixels: rgb
                .create_transform_8bit(Layout::Rgb, &cmyk, Layout::Rgba, o)
                .map_err(bad)?,
            proof: cmyk
                .create_transform_f32(Layout::Rgba, &rgb, Layout::Rgb, o)
                .map_err(bad)?,
            profile: bytes.to_vec(),
            own: profile.is_some(),
        })
    }

    /// The inks for a colour, 0 to 1. Pure black is black ink alone, so small text stays sharp.
    pub fn ink(&self, rgb: [f32; 3]) -> [f32; 4] {
        if rgb.iter().all(|v| *v < 0.002) {
            return [0.0, 0.0, 0.0, 1.0];
        }
        if rgb.iter().all(|v| *v > 0.998) {
            return [0.0; 4];
        }
        let mut out = [0f32; 4];
        let _ = self.inks.transform(&rgb, &mut out);
        out.map(|v| v.clamp(0.0, 1.0))
    }

    /// How inks look on a screen.
    pub fn proof(&self, cmyk: [f32; 4]) -> [f32; 3] {
        let mut out = [0f32; 3];
        let _ = self.proof.transform(&cmyk, &mut out);
        out.map(|v| v.clamp(0.0, 1.0))
    }

    fn picture(&self, rgb: &[u8]) -> Vec<u8> {
        let mut out = vec![0; rgb.len() / 3 * 4];
        for (from, to) in rgb.chunks(3 * 4096).zip(out.chunks_mut(4 * 4096)) {
            let _ = self.pixels.transform(from, to);
        }
        for (p, c) in rgb
            .as_chunks::<3>()
            .0
            .iter()
            .zip(out.as_chunks_mut::<4>().0)
        {
            if *p == [255; 3] {
                *c = [0; 4]; // paper stays clean
            }
        }
        out
    }
}

struct Spot {
    rgb: [u8; 3],
    name: String,
    cmyk: [f32; 4],
}

struct Colours<'a> {
    press: &'a Press,
    exact: HashMap<[u8; 3], [f32; 4]>,
    spots: Vec<Spot>,
}

fn bytes([r, g, b]: [f32; 3]) -> [u8; 3] {
    [r, g, b].map(|v| (v * 255.0).round().clamp(0.0, 255.0) as u8)
}
fn brightness([r, g, b]: [f32; 3]) -> f32 {
    0.2126 * r + 0.7152 * g + 0.0722 * b
}

impl Colours<'_> {
    fn ink(&self, rgb: [f32; 3]) -> [f32; 4] {
        let set = self.exact.get(&bytes(rgb)).copied();
        set.unwrap_or_else(|| self.press.ink(rgb))
    }
    /// The command that sets a colour.
    fn set(&self, rgb: [f32; 3], line: bool, mask: bool) -> String {
        if mask {
            return format!(
                "{} {}\n",
                number(brightness(rgb)),
                if line { "G" } else { "g" }
            );
        }
        if let Some(i) = self.spots.iter().position(|s| s.rgb == bytes(rgb)) {
            let (a, b) = if line { ("CS", "SCN") } else { ("cs", "scn") };
            return format!("/TqSpot{i} {a} 1 {b}\n");
        }
        let c = self.ink(rgb).map(number).join(" ");
        format!("{c} {}\n", if line { "K" } else { "k" })
    }
}

/// Every colour in a drawing, changed. Colours are always set as a space, then numbers.
fn drawing(from: &[u8], c: &Colours, mask: bool) -> Vec<u8> {
    let mut r = Reader { data: from, at: 0 };
    let (mut out, mut held): (Vec<u8>, Vec<&[u8]>) = (Vec::with_capacity(from.len()), Vec::new());
    while let Some(t) = r.token() {
        held.push(t);
        let command = t[0].is_ascii_alphabetic() || matches!(t, b"'" | b"\"");
        if !command || matches!(t, b"true" | b"false" | b"null") {
            continue;
        }
        let n: Vec<f32> = held[..held.len() - 1]
            .iter()
            .filter_map(|v| std::str::from_utf8(v).ok()?.parse().ok())
            .collect();
        match t {
            // Patterns are still chosen by space. The others are put in with the colour.
            b"cs" | b"CS" if held[0] != b"/Pattern" => {}
            b"scn" | b"SCN" | b"rg" | b"RG" | b"sc" | b"SC" if n.len() == 3 => {
                out.extend(c.set([n[0], n[1], n[2]], t[0] < b'a', mask).as_bytes())
            }
            b"scn" | b"SCN" | b"g" | b"G" | b"sc" | b"SC" if n.len() == 1 && held.len() == 2 => {
                out.extend(c.set([n[0]; 3], t[0] < b'a', mask).as_bytes())
            }
            _ => {
                for h in &held {
                    out.extend(*h);
                    out.push(b' ');
                }
                *out.last_mut().unwrap() = b'\n';
            }
        }
        held.clear();
    }
    out
}

/// How many numbers a colour space has, and whether it's one of ours to change.
fn channels(space: Option<&Obj>, pdf: &Pdf) -> usize {
    match space {
        Some(Obj::Name(n)) if n == "DeviceRGB" => 3,
        Some(Obj::Name(n)) if n == "DeviceGray" => 1,
        Some(Obj::Array(a)) => match a.get(1) {
            Some(Obj::Ref(id)) => pdf
                .items
                .get(id)
                .and_then(|i| i.dict().num("N"))
                .unwrap_or(0.0) as usize,
            _ => 0,
        },
        _ => 0,
    }
}

/// A gradient's colours at 33 places, so that it looks the same mixed in inks.
fn ramp(pdf: &Pdf, id: u32, at: f32) -> Vec<f32> {
    let Some(d) = pdf.items.get(&id).map(Item::dict) else {
        return vec![0.0; 3];
    };
    let list = |k: &str| match d.get(k) {
        Some(Obj::Array(a)) => a.iter().filter_map(Obj::num).collect(),
        _ => Vec::new(),
    };
    if d.num("FunctionType") == Some(3.0) {
        let (bounds, encode, domain) = (list("Bounds"), list("Encode"), list("Domain"));
        let parts: Vec<u32> = match d.get("Functions") {
            Some(Obj::Array(a)) => a
                .iter()
                .filter_map(|o| if let Obj::Ref(n) = o { Some(*n) } else { None })
                .collect(),
            _ => Vec::new(),
        };
        let i = bounds
            .iter()
            .filter(|b| at >= **b)
            .count()
            .min(parts.len().saturating_sub(1));
        let low = if i == 0 { domain[0] } else { bounds[i - 1] };
        let high = bounds.get(i).copied().unwrap_or(domain[1]);
        let k = if high > low {
            (at - low) / (high - low)
        } else {
            0.0
        };
        let (a, b) = (
            encode.get(i * 2).copied().unwrap_or(0.0),
            encode.get(i * 2 + 1).copied().unwrap_or(1.0),
        );
        return parts
            .get(i)
            .map_or(vec![0.0; 3], |p| ramp(pdf, *p, a + (b - a) * k));
    }
    list("C0")
        .iter()
        .zip(list("C1"))
        .map(|(a, b)| a + (b - a) * at)
        .collect()
}
/// Where one part of a gradient gives way to the next.
fn joins(pdf: &Pdf, id: u32) -> Vec<f32> {
    match pdf.items.get(&id).and_then(|i| i.dict().get("Bounds")) {
        Some(Obj::Array(a)) => a.iter().filter_map(Obj::num).collect(),
        _ => Vec::new(),
    }
}

/// Change every colour in the file to inks.
fn to_inks(pdf: &mut Pdf, c: &Colours) -> Result<(), String> {
    // Masks say how solid things are, by brightness. Those become greys, not inks.
    let mut masks = BTreeSet::new();
    let mut todo: Vec<u32> = Vec::new();
    for i in pdf.items.values() {
        if let Some(Obj::Dict(m)) = i.dict().get("SMask") {
            if let Some(Obj::Ref(g)) = m.get("G") {
                todo.push(*g);
            }
        }
    }
    fn inside(o: &Obj, to: &mut Vec<u32>) {
        match o {
            Obj::Ref(n) => to.push(*n),
            Obj::Array(a) => a.iter().for_each(|o| inside(o, to)),
            Obj::Dict(d) => d.0.iter().for_each(|(_, o)| inside(o, to)),
            _ => {}
        }
    }
    while let Some(id) = todo.pop() {
        if masks.insert(id) {
            if let Some(i) = pdf.items.get(&id) {
                inside(&i.obj, &mut todo);
            }
        }
    }

    let spots: Vec<(String, Obj)> = c
        .spots
        .iter()
        .enumerate()
        .map(|(i, s)| {
            let f = Obj::dict(vec![
                ("FunctionType", Obj::Raw("2".into())),
                ("Domain", Obj::nums(&[0.0, 1.0])),
                ("C0", Obj::nums(&[0.0; 4])),
                ("C1", Obj::nums(&s.cmyk)),
                ("N", Obj::Raw("1".into())),
            ]);
            (
                format!("TqSpot{i}"),
                Obj::Array(vec![
                    Obj::name("Separation"),
                    Obj::name(&s.name),
                    Obj::name("DeviceCMYK"),
                    f,
                ]),
            )
        })
        .collect();

    for id in pdf.items.keys().copied().collect::<Vec<_>>() {
        let mask = masks.contains(&id);
        let space = Obj::name(if mask { "DeviceGray" } else { "DeviceCMYK" });
        let mut item = pdf.items[&id].clone();
        let d = item.dict().clone();
        let is = |k: &str, v: &str| d.name(k) == Some(v);
        if is("Subtype", "Image") {
            let n = channels(d.get("ColorSpace"), pdf);
            if n == 1 {
                item.dict_mut().set("ColorSpace", Obj::name("DeviceGray"));
            }
            if n == 3 {
                let rgb = if is("Filter", "DCTDecode") {
                    let o = zune_jpeg::zune_core::options::DecoderOptions::default()
                        .jpeg_set_out_colorspace(zune_jpeg::zune_core::colorspace::ColorSpace::RGB);
                    zune_jpeg::JpegDecoder::new_with_options(
                        item.stream.as_deref().unwrap_or_default(),
                        o,
                    )
                    .decode()
                    .map_err(|e| format!("a picture couldn't be read: {e:?}"))?
                } else {
                    item.unpacked()?
                };
                let out = if mask {
                    rgb.as_chunks::<3>()
                        .0
                        .iter()
                        .map(|p| (brightness(p.map(|v| v as f32 / 255.0)) * 255.0).round() as u8)
                        .collect()
                } else {
                    c.press.picture(&rgb)
                };
                item.pack(&out);
                item.dict_mut().set("ColorSpace", space);
                item.dict_mut()
                    .set("BitsPerComponent", Obj::Raw("8".into()));
            }
            item.dict_mut().remove("Interpolate");
        } else if d.get("ShadingType").is_some() {
            let n = channels(d.get("ColorSpace"), pdf);
            if n == 1 {
                item.dict_mut().set("ColorSpace", Obj::name("DeviceGray"));
            } else if let (3, Some(Obj::Ref(f))) = (n, d.get("Function")) {
                let f = *f;
                // Between two joins the mix is smooth. At a join it may not be, so each part gets its own places.
                let mut at = vec![0.0];
                at.extend(joins(pdf, f));
                at.push(1.0);
                let mut parts = Vec::new();
                for w in at.windows(2) {
                    let (a, b) = (w[0], w[1]);
                    let mut data = Vec::new();
                    for i in 0..33 {
                        // Just inside the ends, so a sharp change stays sharp.
                        let t = (a + (b - a) * i as f32 / 32.0)
                            .clamp(a, if b < 1.0 { (b - 1e-5).max(a) } else { b });
                        let v = ramp(pdf, f, t);
                        let rgb = [v[0], v[1], v[2]];
                        let out = if mask {
                            vec![brightness(rgb)]
                        } else {
                            c.ink(rgb).to_vec()
                        };
                        out.iter().for_each(|v| {
                            data.extend(
                                ((v.clamp(0.0, 1.0) * 65535.0).round() as u16).to_be_bytes(),
                            )
                        });
                    }
                    let range = [0.0, 1.0].repeat(if mask { 1 } else { 4 });
                    let dict = Obj::dict(vec![
                        ("FunctionType", Obj::Raw("0".into())),
                        ("Domain", Obj::nums(&[0.0, 1.0])),
                        ("Range", Obj::nums(&range)),
                        ("Size", Obj::nums(&[33.0])),
                        ("BitsPerSample", Obj::Raw("16".into())),
                    ]);
                    parts.push(Obj::Ref(pdf.add(Item::packed(dict, &data))));
                }
                let whole = if parts.len() == 1 {
                    parts.remove(0)
                } else {
                    let encode = [0.0, 1.0].repeat(parts.len());
                    let dict = Obj::dict(vec![
                        ("FunctionType", Obj::Raw("3".into())),
                        ("Domain", Obj::nums(&[0.0, 1.0])),
                        ("Functions", Obj::Array(parts)),
                        ("Bounds", Obj::nums(&at[1..at.len() - 1])),
                        ("Encode", Obj::nums(&encode)),
                    ]);
                    Obj::Ref(pdf.add(Item {
                        obj: dict,
                        stream: None,
                    }))
                };
                item.dict_mut().set("Function", whole);
                item.dict_mut().set("ColorSpace", space);
            }
        } else if is("Subtype", "Form") || is("Type", "Page") || d.get("PatternType").is_some() {
            if item.stream.is_some() {
                let data = drawing(&item.unpacked()?, c, mask);
                item.pack(&data);
            } else if let Some(Obj::Ref(page)) = d.get("Contents") {
                let page = *page;
                let mut content = pdf.items[&page].clone();
                let data = drawing(&content.unpacked()?, c, false);
                content.pack(&data);
                pdf.items.insert(page, content);
            }
            if let Some(Obj::Dict(g)) = item.dict_mut().get_mut("Group") {
                g.set("CS", space);
            }
            if let Some(Obj::Dict(res)) = item.dict_mut().get_mut("Resources") {
                res.remove("ProcSet");
                res.remove("ColorSpace");
                if !spots.is_empty() && !mask {
                    res.set("ColorSpace", Obj::Dict(Dict(spots.clone())));
                }
            }
        }
        pdf.items.insert(id, item);
    }
    Ok(())
}

/// Whether anything is see-through or mixes with what is under it.
fn mixes(pdf: &Pdf) -> bool {
    pdf.items.values().any(|i| {
        let d = i.dict();
        let state = d.name("Type") == Some("ExtGState")
            && (["ca", "CA"]
                .iter()
                .any(|k| d.num(k).is_some_and(|v| v < 0.9999))
                || d.name("BM").is_some_and(|b| b != "Normal")
                || matches!(d.get("SMask"), Some(Obj::Dict(_))));
        state || (d.name("Subtype") == Some("Image") && d.get("SMask").is_some())
    })
}

/// The whole page as one picture, for presses that can't mix.
fn flattened(tree: &Tree, press: &Press) -> Result<(Pdf, f32), String> {
    let (w, h) = (tree.size().width(), tree.size().height());
    let k = (DPI / 72.0).min((MOST_DOTS / (w * h)).sqrt());
    let (pw, ph) = ((w * k).ceil() as u32, (h * k).ceil() as u32);
    let mut pixels = Pixmap::new(pw, ph).ok_or("that page is too large")?;
    pixels.fill(Color::WHITE);
    resvg::render(tree, Transform::from_scale(k, k), &mut pixels.as_mut());
    let rgb: Vec<u8> = pixels
        .data()
        .as_chunks::<4>()
        .0
        .iter()
        .flat_map(|p| [p[0], p[1], p[2]])
        .collect();
    let mut pdf = Pdf {
        items: Default::default(),
    };
    let image = Item::packed(
        Obj::dict(vec![
            ("Type", Obj::name("XObject")),
            ("Subtype", Obj::name("Image")),
            ("Width", Obj::Raw(pw.to_string())),
            ("Height", Obj::Raw(ph.to_string())),
            ("ColorSpace", Obj::name("DeviceCMYK")),
            ("BitsPerComponent", Obj::Raw("8".into())),
        ]),
        &press.picture(&rgb),
    );
    let image = pdf.add(image);
    let draw = format!("q {} 0 0 {} 0 0 cm /Page Do Q\n", number(w), number(h));
    let contents = pdf.add(Item::packed(Obj::dict(vec![]), draw.as_bytes()));
    let (page, pages, root) = (contents + 1, contents + 2, contents + 3);
    let plain = |obj| Item { obj, stream: None };
    pdf.items.insert(
        page,
        plain(Obj::dict(vec![
            ("Type", Obj::name("Page")),
            ("Parent", Obj::Ref(pages)),
            ("Contents", Obj::Ref(contents)),
            (
                "Resources",
                Obj::dict(vec![(
                    "XObject",
                    Obj::dict(vec![("Page", Obj::Ref(image))]),
                )]),
            ),
        ])),
    );
    pdf.items.insert(
        pages,
        plain(Obj::dict(vec![
            ("Type", Obj::name("Pages")),
            ("Count", Obj::Raw("1".into())),
            ("Kids", Obj::Array(vec![Obj::Ref(page)])),
        ])),
    );
    pdf.items.insert(
        root,
        plain(Obj::dict(vec![
            ("Type", Obj::name("Catalog")),
            ("Pages", Obj::Ref(pages)),
        ])),
    );
    Ok((pdf, k * 72.0))
}

/// Crop marks, and the crosses that show whether the plates line up. Drawn in every ink.
fn marks(edge: f32, bleed: f32, w: f32, h: f32) -> String {
    let gap = bleed.max(2.0 * MM);
    let mut out = String::from("q /TqAll CS 1 SCN 0.25 w 0 J [] 0 d\n");
    let p = |v: &[f32]| v.iter().map(|v| number(*v)).collect::<Vec<_>>().join(" ");
    let line = |x0, y0, x1, y1| format!("{} m {} l S\n", p(&[x0, y0]), p(&[x1, y1]));
    let (l, b, r, t) = (edge, edge, edge + w, edge + h);
    let reach = (edge - gap).min(5.0 * MM);
    for x in [l, r] {
        out += &line(x, b - gap, x, b - gap - reach);
        out += &line(x, t + gap, x, t + gap + reach);
    }
    for y in [b, t] {
        out += &line(l - gap, y, l - gap - reach, y);
        out += &line(r + gap, y, r + gap + reach, y);
    }
    let far = gap + reach / 2.0;
    for (x, y) in [
        (l + w / 2.0, b - far),
        (l + w / 2.0, t + far),
        (l - far, b + h / 2.0),
        (r + far, b + h / 2.0),
    ] {
        let s = reach / 2.0;
        out += &line(x - s, y, x + s, y);
        out += &line(x, y - s, x, y + s);
        let (q, k) = (s * 0.6, s * 0.6 * 0.5523);

        out += &format!(
            "{} m {} c {} c {} c {} c S\n",
            p(&[x + q, y]),
            p(&[x + q, y + k, x + k, y + q, x, y + q]),
            p(&[x - k, y + q, x - q, y + k, x - q, y]),
            p(&[x - q, y - k, x - k, y - q, x, y - q]),
            p(&[x + k, y - q, x + q, y - k, x + q, y]),
        );
    }
    out + "Q\n"
}

/// How large the sheet is, in points: page, bleed and room for marks.
pub fn sheet(job: &Job) -> (f32, f32, f32) {
    let edge = (job.bleed.max(0.0) + job.marks.map_or(0.0, |m| m.max(0.0))) * MM;
    (
        job.width * MM + edge * 2.0,
        job.height * MM + edge * 2.0,
        edge,
    )
}

/// `tree` is the whole sheet, in points. Returns the file and, if it had to be flattened, at how many dots per inch.
pub fn print(tree: &Tree, job: &Job, press: &Press) -> Result<(Vec<u8>, Option<f32>), String> {
    let (w, h, edge) = sheet(job);
    if !(job.width >= 1.0
        && job.height >= 1.0
        && w <= 14_400.0
        && h <= 14_400.0
        && job.bleed >= 0.0)
    {
        return Err("The page has to be between 1 mm and 5 m wide and high.".into());
    }
    if (tree.size().width() - w).abs() > 0.5 || (tree.size().height() - h).abs() > 0.5 {
        return Err("The drawing isn't the size of the sheet.".into());
    }
    if job.id.len() != 32
        || !job.id.bytes().all(|b| b.is_ascii_hexdigit())
        || !job.date.is_ascii()
        || job.date.len() < 19
    {
        return Err("The job needs a date and an id.".into());
    }
    let mut colours = Colours {
        press,
        exact: HashMap::new(),
        spots: Vec::new(),
    };
    for i in &job.inks {
        let Some(v) = i
            .color
            .get(1..7)
            .and_then(|h| u32::from_str_radix(h, 16).ok())
        else {
            continue;
        };
        let rgb = [(v >> 16) as u8, (v >> 8) as u8, v as u8];
        let cmyk = i.cmyk.map(|v| (v / 100.0).clamp(0.0, 1.0));
        colours.exact.insert(rgb, cmyk);
        if let Some(name) = i.spot.as_deref().map(str::trim).filter(|n| !n.is_empty()) {
            colours.spots.push(Spot {
                rgb,
                name: name.into(),
                cmyk,
            });
        }
    }

    let unit = if job.unit > 0.0 { job.unit } else { 1.0 };
    let raster_scale = (DPI / 72.0).min((MOST_DOTS / (w * h)).sqrt()) * unit;
    let options = svg2pdf::ConversionOptions {
        raster_scale,
        ..Default::default()
    };
    let made = svg2pdf::to_pdf(tree, options, svg2pdf::PageOptions::default())
        .map_err(|e| e.to_string())?;
    let mut pdf = Pdf::read(&made)?;
    let mut dots = None;
    if job.flat && mixes(&pdf) {
        let (flat, dpi) = flattened(tree, press)?;
        (pdf, dots) = (flat, Some(dpi));
    } else {
        to_inks(&mut pdf, &colours)?;
    }

    let lost = "the PDF couldn't be read";
    let (root, page) = (
        pdf.find("Catalog").ok_or(lost)?,
        pdf.find("Page").ok_or(lost)?,
    );
    if job.flat {
        pdf.items.values_mut().for_each(|i| {
            if matches!(i.obj, Obj::Dict(_)) {
                i.dict_mut().remove("Group")
            }
        });
    }
    let bleed = job.bleed * MM;
    let all = [0.0, 0.0, w, h];
    let inset = |by: f32| Obj::nums(&[by, by, w - by, h - by]);
    let drawn = job
        .marks
        .map(|_| marks(edge, bleed, job.width * MM, job.height * MM));
    let extra = drawn.map(|m| pdf.add(Item::packed(Obj::dict(vec![]), m.as_bytes())));
    let p = pdf.items.get_mut(&page).ok_or(lost)?.dict_mut();
    p.set("MediaBox", Obj::nums(&all));
    p.set("BleedBox", inset(edge - bleed));
    p.set("TrimBox", inset(edge));
    if let Some(extra) = extra {
        let Some(contents) = p.get("Contents").cloned() else {
            return Err(lost.into());
        };
        p.set("Contents", Obj::Array(vec![contents, Obj::Ref(extra)]));
        let every = Obj::Array(vec![
            Obj::name("Separation"),
            Obj::name("All"),
            Obj::name("DeviceCMYK"),
            Obj::dict(vec![
                ("FunctionType", Obj::Raw("2".into())),
                ("Domain", Obj::nums(&[0.0, 1.0])),
                ("C0", Obj::nums(&[0.0; 4])),
                ("C1", Obj::nums(&[1.0; 4])),
                ("N", Obj::Raw("1".into())),
            ]),
        ]);
        if let Some(Obj::Dict(res)) = p.get_mut("Resources") {
            match res.get_mut("ColorSpace") {
                Some(Obj::Dict(c)) => c.set("TqAll", every),
                _ => res.set("ColorSpace", Obj::dict(vec![("TqAll", every)])),
            }
        }
    }

    let icc = pdf.add(Item::packed(
        Obj::dict(vec![("N", Obj::Raw("4".into()))]),
        &press.profile,
    ));
    let mut intent = vec![
        ("Type", Obj::name("OutputIntent")),
        ("S", Obj::name("GTS_PDFX")),
        (
            "OutputConditionIdentifier",
            Obj::text(if press.own { "Custom" } else { "CGATS TR 001" }),
        ),
        (
            "Info",
            Obj::text(if press.own {
                "The print shop's own profile"
            } else {
                "Coated paper, US web offset (CGATS TR 001)"
            }),
        ),
        ("DestOutputProfile", Obj::Ref(icc)),
    ];
    if !press.own {
        intent.push(("RegistryName", Obj::text("http://www.color.org")));
    }
    let title = if job.title.is_empty() {
        "Design"
    } else {
        &job.title
    };
    let date = format!("D:{}Z", job.date[..19].replace(['-', ':', 'T'], ""));
    let x = if job.flat { "PDF/X-1a:2003" } else { "PDF/X-4" };
    let xmp = metadata(title, &job.date[..19], &job.id, x);
    let xmp = pdf.add(Item {
        obj: Obj::dict(vec![
            ("Type", Obj::name("Metadata")),
            ("Subtype", Obj::name("XML")),
        ]),
        stream: Some(xmp.into_bytes()),
    });
    let r = pdf.items.get_mut(&root).ok_or(lost)?.dict_mut();
    r.set("OutputIntents", Obj::Array(vec![Obj::dict(intent)]));
    r.set("Metadata", Obj::Ref(xmp));
    let mut info = vec![
        ("Title", Obj::text(title)),
        ("Creator", Obj::text("Teqli")),
        ("Producer", Obj::text("Teqli")),
        ("CreationDate", Obj::text(&date)),
        ("ModDate", Obj::text(&date)),
        ("Trapped", Obj::name("False")),
    ];
    if job.flat {
        info.push(("GTS_PDFXVersion", Obj::text(x)));
    }
    let info = pdf.add(Item {
        obj: Obj::dict(info),
        stream: None,
    });
    Ok((
        pdf.write(if job.flat { "1.4" } else { "1.6" }, root, info, &job.id),
        dots,
    ))
}

fn metadata(title: &str, date: &str, id: &str, x: &str) -> String {
    let title = title.replace('&', "&amp;").replace('<', "&lt;");
    let uuid = format!(
        "uuid:{}-{}-{}-{}-{}",
        &id[..8],
        &id[8..12],
        &id[12..16],
        &id[16..20],
        &id[20..]
    );
    format!(
        r#"<?xpacket begin="{bom}" id="W5M0MpCehiHzreSzNTczkc9d"?>
<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:xmp="http://ns.adobe.com/xap/1.0/" xmlns:xmpMM="http://ns.adobe.com/xap/1.0/mm/" xmlns:pdf="http://ns.adobe.com/pdf/1.3/" xmlns:pdfxid="http://www.npes.org/pdfx/ns/id/">
<dc:format>application/pdf</dc:format><dc:title><rdf:Alt><rdf:li xml:lang="x-default">{title}</rdf:li></rdf:Alt></dc:title>
<xmp:CreatorTool>Teqli</xmp:CreatorTool><xmp:CreateDate>{date}Z</xmp:CreateDate><xmp:ModifyDate>{date}Z</xmp:ModifyDate><xmp:MetadataDate>{date}Z</xmp:MetadataDate>
<xmpMM:DocumentID>{uuid}</xmpMM:DocumentID><xmpMM:InstanceID>{uuid}</xmpMM:InstanceID><xmpMM:RenditionClass>default</xmpMM:RenditionClass><xmpMM:VersionID>1</xmpMM:VersionID>
<pdf:Producer>Teqli</pdf:Producer><pdf:Trapped>False</pdf:Trapped><pdfxid:GTS_PDFXVersion>{x}</pdfxid:GTS_PDFXVersion>
</rdf:Description></rdf:RDF></x:xmpmeta>
<?xpacket end="w"?>"#,
        bom = '\u{feff}'
    )
}
