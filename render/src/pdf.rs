//! Just enough PDF to change the files `svg2pdf` writes: whole objects, one
//! cross-reference table, streams with a direct length. Not a general reader.

use std::collections::BTreeMap;

#[derive(Clone, Debug, PartialEq)]
pub enum Obj {
    /// Numbers, booleans, null and strings, as they are written.
    Raw(String),
    Name(String),
    Array(Vec<Obj>),
    Dict(Dict),
    Ref(u32),
}

#[derive(Clone, Debug, Default, PartialEq)]
pub struct Dict(pub Vec<(String, Obj)>);

impl Dict {
    pub fn get(&self, key: &str) -> Option<&Obj> {
        self.0.iter().find(|(k, _)| k == key).map(|(_, v)| v)
    }
    pub fn get_mut(&mut self, key: &str) -> Option<&mut Obj> {
        self.0.iter_mut().find(|(k, _)| k == key).map(|(_, v)| v)
    }
    pub fn set(&mut self, key: &str, value: Obj) {
        match self.get_mut(key) {
            Some(v) => *v = value,
            None => self.0.push((key.into(), value)),
        }
    }
    pub fn remove(&mut self, key: &str) {
        self.0.retain(|(k, _)| k != key);
    }
    pub fn name(&self, key: &str) -> Option<&str> {
        match self.get(key) {
            Some(Obj::Name(n)) => Some(n),
            _ => None,
        }
    }
    pub fn num(&self, key: &str) -> Option<f32> {
        self.get(key)?.num()
    }
}

impl Obj {
    pub fn num(&self) -> Option<f32> {
        match self {
            Obj::Raw(s) => s.parse().ok(),
            _ => None,
        }
    }
    pub fn nums(list: &[f32]) -> Obj {
        Obj::Array(list.iter().map(|v| Obj::Raw(number(*v))).collect())
    }
    pub fn name(s: &str) -> Obj {
        Obj::Name(s.into())
    }
    pub fn dict(items: Vec<(&str, Obj)>) -> Obj {
        Obj::Dict(Dict(
            items.into_iter().map(|(k, v)| (k.into(), v)).collect(),
        ))
    }
    /// A string, in UTF-16 when it needs it.
    pub fn text(s: &str) -> Obj {
        let mut out = String::from("<");
        if s.is_ascii() {
            s.bytes().for_each(|b| out += &format!("{b:02X}"));
        } else {
            out += "FEFF";
            s.encode_utf16().for_each(|u| out += &format!("{u:04X}"));
        }
        Obj::Raw(out + ">")
    }
    fn write(&self, out: &mut Vec<u8>) {
        match self {
            Obj::Raw(s) => out.extend(s.as_bytes()),
            Obj::Name(n) => {
                out.push(b'/');
                for b in n.bytes() {
                    if b.is_ascii_graphic() && !b"#()<>[]{}/%".contains(&b) {
                        out.push(b)
                    } else {
                        out.extend(format!("#{b:02X}").as_bytes())
                    }
                }
            }
            Obj::Ref(n) => out.extend(format!("{n} 0 R").as_bytes()),
            Obj::Array(a) => {
                out.push(b'[');
                for (i, v) in a.iter().enumerate() {
                    if i > 0 {
                        out.push(b' ');
                    }
                    v.write(out);
                }
                out.push(b']');
            }
            Obj::Dict(d) => {
                out.extend(b"<<");
                for (k, v) in &d.0 {
                    Obj::Name(k.clone()).write(out);
                    out.push(b' ');
                    v.write(out);
                }
                out.extend(b">>");
            }
        }
    }
}

pub fn number(v: f32) -> String {
    let s = format!("{v:.4}");
    let s = s.trim_end_matches('0').trim_end_matches('.');
    if s.is_empty() || s == "-0" { "0" } else { s }.into()
}

#[derive(Clone, Debug)]
pub struct Item {
    pub obj: Obj,
    /// As stored: packed if the dictionary says so.
    pub stream: Option<Vec<u8>>,
}

impl Item {
    pub fn dict(&self) -> &Dict {
        static NONE: Dict = Dict(Vec::new());
        match &self.obj {
            Obj::Dict(d) => d,
            _ => &NONE,
        }
    }
    pub fn dict_mut(&mut self) -> &mut Dict {
        if !matches!(self.obj, Obj::Dict(_)) {
            self.obj = Obj::Dict(Dict::default());
        }
        match &mut self.obj {
            Obj::Dict(d) => d,
            _ => unreachable!(),
        }
    }
    pub fn unpacked(&self) -> Result<Vec<u8>, String> {
        let data = self.stream.as_deref().unwrap_or_default();
        match self.dict().name("Filter") {
            None => Ok(data.to_vec()),
            Some("FlateDecode") => miniz_oxide::inflate::decompress_to_vec_zlib(data)
                .map_err(|_| "a part of the PDF couldn't be read".into()),
            Some(f) => Err(format!("{f} parts aren't handled")),
        }
    }
    pub fn pack(&mut self, data: &[u8]) {
        self.stream = Some(miniz_oxide::deflate::compress_to_vec_zlib(data, 6));
        let d = self.dict_mut();
        d.set("Filter", Obj::name("FlateDecode"));
        d.remove("DecodeParms");
    }
    pub fn packed(dict: Obj, data: &[u8]) -> Item {
        let mut i = Item {
            obj: dict,
            stream: None,
        };
        i.pack(data);
        i
    }
}

pub struct Pdf {
    pub items: BTreeMap<u32, Item>,
}

impl Pdf {
    pub fn read(data: &[u8]) -> Result<Pdf, String> {
        let mut r = Reader { data, at: 0 };
        let mut items = BTreeMap::new();
        while let Some(word) = r.word() {
            if word == b"xref" {
                break;
            }
            let Some(id) = std::str::from_utf8(word).ok().and_then(|s| s.parse().ok()) else {
                continue; // the header
            };
            r.word();
            if r.word() != Some(b"obj") {
                return Err("the PDF couldn't be read".into());
            }
            let obj = r.object().ok_or("the PDF couldn't be read")?;
            let mut item = Item { obj, stream: None };
            let mark = r.at;
            if r.word() == Some(b"stream") {
                if r.data.get(r.at) == Some(&b'\r') {
                    r.at += 1;
                }
                r.at += 1;
                let len = item.dict().num("Length").unwrap_or(0.0) as usize;
                let part = data.get(r.at..r.at + len).ok_or("the PDF is cut short")?;
                item.stream = Some(part.to_vec());
                r.at += len;
                r.word();
            } else {
                r.at = mark;
            }
            r.word(); // endobj
            items.insert(id, item);
        }
        Ok(Pdf { items })
    }

    pub fn add(&mut self, item: Item) -> u32 {
        let id = self.items.keys().last().map_or(1, |i| i + 1);
        self.items.insert(id, item);
        id
    }

    pub fn find(&self, kind: &str) -> Option<u32> {
        self.items
            .iter()
            .find(|(_, i)| i.dict().name("Type") == Some(kind))
            .map(|(id, _)| *id)
    }

    /// Files of one page each, as one file with a page for each.
    pub fn join(files: &[Vec<u8>]) -> Result<Vec<u8>, String> {
        fn shift(o: &mut Obj, by: u32) {
            match o {
                Obj::Ref(n) => *n += by,
                Obj::Array(a) => a.iter_mut().for_each(|o| shift(o, by)),
                Obj::Dict(d) => d.0.iter_mut().for_each(|(_, o)| shift(o, by)),
                _ => {}
            }
        }
        let (mut all, mut pages) = (
            Pdf {
                items: BTreeMap::new(),
            },
            Vec::new(),
        );
        for f in files {
            let one = Pdf::read(f)?;
            let by = all.items.keys().last().copied().unwrap_or(0);
            pages.push(one.find("Page").ok_or("a page is missing")? + by);
            for (id, mut item) in one.items {
                shift(&mut item.obj, by);
                all.items.insert(id + by, item);
            }
        }
        let plain = |obj| Item { obj, stream: None };
        let tree = all.add(plain(Obj::dict(vec![
            ("Type", Obj::name("Pages")),
            ("Count", Obj::Raw(pages.len().to_string())),
            ("Kids", Obj::Array(pages.iter().map(|p| Obj::Ref(*p)).collect())),
        ])));
        for p in &pages {
            if let Some(page) = all.items.get_mut(p) {
                page.dict_mut().set("Parent", Obj::Ref(tree));
            }
        }
        let root = all.add(plain(Obj::dict(vec![
            ("Type", Obj::name("Catalog")),
            ("Pages", Obj::Ref(tree)),
        ])));
        let info = all.add(plain(Obj::dict(vec![("Producer", Obj::text("Teqli"))])));
        // Made from what is in it, so the same screens always make the same file.
        let id = files.iter().flatten().fold(0xcbf2_9ce4_8422_2325_u64, |h, b| {
            (h ^ u64::from(*b)).wrapping_mul(0x0100_0000_01b3)
        });
        Ok(all.write("1.7", root, info, &format!("{id:016X}{id:016X}")))
    }

    /// Leave out what nothing leads to any more.
    fn prune(&mut self, roots: &[u32]) {
        fn refs(o: &Obj, to: &mut Vec<u32>) {
            match o {
                Obj::Ref(n) => to.push(*n),
                Obj::Array(a) => a.iter().for_each(|o| refs(o, to)),
                Obj::Dict(d) => d.0.iter().for_each(|(_, o)| refs(o, to)),
                _ => {}
            }
        }
        let (mut todo, mut keep) = (roots.to_vec(), std::collections::BTreeSet::new());
        while let Some(id) = todo.pop() {
            if keep.insert(id) {
                if let Some(i) = self.items.get(&id) {
                    refs(&i.obj, &mut todo);
                }
            }
        }
        self.items.retain(|id, _| keep.contains(id));
    }

    pub fn write(mut self, version: &str, root: u32, info: u32, id: &str) -> Vec<u8> {
        self.prune(&[root, info]);
        let mut out = format!("%PDF-{version}\n%").into_bytes();
        out.extend([0xE2, 0xE3, 0xCF, 0xD3, b'\n']);
        let size = self.items.keys().last().map_or(1, |i| i + 1);
        let mut places = vec![None; size as usize];
        for (n, item) in &mut self.items {
            places[*n as usize] = Some(out.len());
            out.extend(format!("{n} 0 obj\n").as_bytes());
            if let Some(len) = item.stream.as_ref().map(Vec::len) {
                item.dict_mut().set("Length", Obj::Raw(len.to_string()));
            }
            item.obj.write(&mut out);
            if let Some(s) = &item.stream {
                out.extend(b"\nstream\n");
                out.extend(s);
                out.extend(b"\nendstream");
            }
            out.extend(b"\nendobj\n");
        }
        let at = out.len();
        out.extend(format!("xref\n0 {size}\n0000000000 65535 f \n").as_bytes());
        for p in &places[1..] {
            let line = match p {
                Some(p) => format!("{p:010} 00000 n \n"),
                None => "0000000000 65535 f \n".into(),
            };
            out.extend(line.as_bytes());
        }
        out.extend(format!("trailer\n<</Size {size}/Root {root} 0 R/Info {info} 0 R/ID[<{id}><{id}>]>>\nstartxref\n{at}\n%%EOF\n").as_bytes());
        out
    }
}

/// Reads objects, and the words of a drawing.
pub struct Reader<'a> {
    pub data: &'a [u8],
    pub at: usize,
}

const SPACE: &[u8] = b" \n\r\t\x0c\0";
const MARKS: &[u8] = b"()<>[]{}/%";

impl<'a> Reader<'a> {
    fn skip(&mut self) {
        while let Some(b) = self.data.get(self.at) {
            if *b == b'%' {
                while !matches!(self.data.get(self.at), None | Some(b'\n' | b'\r')) {
                    self.at += 1;
                }
            } else if SPACE.contains(b) {
                self.at += 1;
            } else {
                break;
            }
        }
    }
    fn plain(&mut self) -> &'a [u8] {
        let from = self.at;
        while let Some(b) = self.data.get(self.at) {
            if SPACE.contains(b) || MARKS.contains(b) {
                break;
            }
            self.at += 1;
        }
        &self.data[from..self.at]
    }
    fn word(&mut self) -> Option<&'a [u8]> {
        self.skip();
        if self.at >= self.data.len() {
            return None;
        }
        let w = self.plain();
        if w.is_empty() {
            self.at += 1;
        }
        Some(w)
    }
    /// One thing in a drawing: a value, a name, a string or a command. `[` and `]` come alone.
    pub fn token(&mut self) -> Option<&'a [u8]> {
        self.skip();
        let from = self.at;
        match *self.data.get(from)? {
            b'/' => {
                self.at += 1;
                self.plain();
            }
            b'(' => {
                let mut depth = 0;
                loop {
                    match self.data.get(self.at)? {
                        b'\\' => self.at += 1,
                        b'(' => depth += 1,
                        b')' => depth -= 1,
                        _ => {}
                    }
                    self.at += 1;
                    if depth == 0 {
                        break;
                    }
                }
            }
            b'<' if self.data.get(from + 1) != Some(&b'<') => {
                while *self.data.get(self.at)? != b'>' {
                    self.at += 1;
                }
                self.at += 1;
            }
            b'<' | b'>' => self.at += 2,
            b'[' | b']' | b'{' | b'}' | b')' => self.at += 1,
            _ => {
                self.plain();
            }
        }
        self.data.get(from..self.at)
    }
    fn object(&mut self) -> Option<Obj> {
        let t = self.token()?;
        Some(match t {
            b"<<" => {
                let mut d = Dict::default();
                loop {
                    match self.token()? {
                        b">>" => break Obj::Dict(d),
                        k if k[0] == b'/' => d.0.push((name(k), self.object()?)),
                        _ => return None,
                    }
                }
            }
            b"[" => {
                let mut a = Vec::new();
                loop {
                    self.skip();
                    if self.data.get(self.at)? == &b']' {
                        self.at += 1;
                        break Obj::Array(a);
                    }
                    a.push(self.object()?);
                }
            }
            _ if t[0] == b'/' => Obj::Name(name(t)),
            _ => {
                let s = String::from_utf8(t.to_vec()).ok().or_else(|| {
                    // Bytes that aren't text, in a string: written out as digits instead.
                    let inside = t.get(1..t.len() - 1)?;
                    Some(format!(
                        "<{}>",
                        inside
                            .iter()
                            .map(|b| format!("{b:02X}"))
                            .collect::<String>()
                    ))
                })?;
                if let Ok(n) = s.parse::<u32>() {
                    let mark = self.at;
                    if self.token().is_some_and(|g| g == b"0") && self.token() == Some(b"R") {
                        return Some(Obj::Ref(n));
                    }
                    self.at = mark;
                }
                Obj::Raw(s)
            }
        })
    }
}

fn name(t: &[u8]) -> String {
    let (mut out, mut i) = (Vec::new(), 1);
    while i < t.len() {
        let hex = (t[i] == b'#')
            .then(|| std::str::from_utf8(t.get(i + 1..i + 3)?).ok())
            .flatten()
            .and_then(|h| u8::from_str_radix(h, 16).ok());
        out.push(hex.unwrap_or(t[i]));
        i += if hex.is_some() { 3 } else { 1 };
    }
    String::from_utf8_lossy(&out).into_owned()
}
