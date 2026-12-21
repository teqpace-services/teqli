// The Teqli editor in its own window, with real Open and Save. The editor is
// the same web page as on the site; the commands below are all it can ask for.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::collections::HashSet;
use std::path::PathBuf;
use std::sync::Mutex;

use serde::Serialize;
use tauri::ipc::{InvokeBody, Request};
use tauri::{AppHandle, State, WebviewUrl, WebviewWindowBuilder};
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_opener::OpenerExt;

/// Files the person has picked in a dialog. The page can't read or write any others.
#[derive(Default)]
struct Picked(Mutex<HashSet<PathBuf>>);

#[derive(Serialize)]
struct Opened {
    path: PathBuf,
    text: String,
}

#[tauri::command(async)]
fn open_teq(app: AppHandle, picked: State<Picked>) -> Result<Option<Opened>, String> {
    let Some(file) = app
        .dialog()
        .file()
        .add_filter("Teqli design", &["json", "teq"])
        .blocking_pick_file()
    else {
        return Ok(None);
    };
    let path = file.into_path().map_err(|e| e.to_string())?;
    let text = std::fs::read_to_string(&path).map_err(|e| e.to_string())?;
    picked.0.lock().unwrap().insert(path.clone());
    Ok(Some(Opened { path, text }))
}

/// Save the request's bytes. With a `path` header, over that file if the person
/// picked it before; otherwise ask where, suggesting the `name` header.
/// Returns the path, or nothing if they cancelled.
#[tauri::command(async)]
fn save_file(
    app: AppHandle,
    picked: State<Picked>,
    request: Request<'_>,
) -> Result<Option<PathBuf>, String> {
    let InvokeBody::Raw(bytes) = request.body() else {
        return Err("expected a file".into());
    };
    let header = |k: &str| {
        let v = request.headers().get(k)?.to_str().ok()?;
        (!v.is_empty()).then(|| decode(v))
    };
    let known = header("path")
        .map(PathBuf::from)
        .filter(|p| picked.0.lock().unwrap().contains(p));
    let path = match known {
        Some(p) => p,
        None => {
            let name = header("name").unwrap_or_else(|| "design".into());
            let Some(file) = app.dialog().file().set_file_name(name).blocking_save_file() else {
                return Ok(None);
            };
            file.into_path().map_err(|e| e.to_string())?
        }
    };
    write(&path, bytes).map_err(|e| format!("It couldn't be saved: {e}"))?;
    picked.0.lock().unwrap().insert(path.clone());
    Ok(Some(path))
}

/// Write next to the file first, so a full disk can't leave half a design.
fn write(path: &std::path::Path, bytes: &[u8]) -> std::io::Result<()> {
    let mut name = path.file_name().unwrap_or_default().to_os_string();
    name.push(".saving");
    let part = path.with_file_name(name);
    std::fs::write(&part, bytes)
        .and_then(|()| std::fs::rename(&part, path))
        .inspect_err(|_| {
            let _ = std::fs::remove_file(&part);
        })
}

/// Headers only carry ASCII, so the page sends names with encodeURIComponent.
fn decode(s: &str) -> String {
    let b = s.as_bytes();
    let (mut out, mut i) = (Vec::with_capacity(b.len()), 0);
    while i < b.len() {
        let hex = (b[i] == b'%')
            .then(|| s.get(i + 1..i + 3))
            .flatten()
            .and_then(|h| u8::from_str_radix(h, 16).ok());
        out.push(hex.unwrap_or(b[i]));
        i += if hex.is_some() { 3 } else { 1 };
    }
    String::from_utf8_lossy(&out).into_owned()
}

/// Where a folder kept by Teqli has a mark of its own, so it never writes into someone else's.
const MARK: &str = ".git/teqli";

/// A project as an ordinary Git folder: the design's files and its versions as commits. The body is the files, each
/// as a 4-byte name length, the name, a 4-byte length and the bytes. With a `folder` header it goes into a folder the
/// person picked before, if Teqli made it and nobody has added versions since (`was`, the last version Teqli wrote);
/// otherwise they pick an empty folder. Returns the folder, or nothing if they cancelled.
#[tauri::command(async)]
fn keep_folder(
    app: AppHandle,
    picked: State<Picked>,
    request: Request<'_>,
) -> Result<Option<PathBuf>, String> {
    let InvokeBody::Raw(body) = request.body() else {
        return Err("expected files".into());
    };
    let header = |k: &str| {
        let v = request.headers().get(k)?.to_str().ok()?;
        (!v.is_empty()).then(|| decode(v))
    };
    let files = unpack(body)?;
    let known = header("folder")
        .map(PathBuf::from)
        .filter(|p| picked.0.lock().unwrap().contains(p) && p.join(MARK).exists());
    let folder = match known {
        Some(f) => {
            let now = std::fs::read_to_string(f.join(".git/refs/heads/main")).unwrap_or_default();
            if header("was").is_some_and(|was| was.trim() != now.trim()) {
                return Err("Someone added versions to that folder outside Teqli. Pick another folder.".into());
            }
            f
        }
        None => {
            let Some(f) = app.dialog().file().blocking_pick_folder() else {
                return Ok(None);
            };
            let f = f.into_path().map_err(|e| e.to_string())?;
            let empty = std::fs::read_dir(&f)
                .map_err(|e| e.to_string())?
                .flatten()
                .all(|e| e.file_name().to_string_lossy().starts_with('.') && e.file_name() != ".git");
            if !empty && !f.join(MARK).exists() {
                return Err("That folder already has things in it. Pick an empty one.".into());
            }
            f
        }
    };
    put_folder(&folder, &files).map_err(|e| format!("It couldn't be saved: {e}"))?;
    picked.0.lock().unwrap().insert(folder.clone());
    Ok(Some(folder))
}

fn unpack(mut b: &[u8]) -> Result<Vec<(String, &[u8])>, String> {
    fn take<'a>(b: &mut &'a [u8]) -> Result<&'a [u8], String> {
        let n = b.get(..4).ok_or("cut short")?;
        let n = u32::from_be_bytes(n.try_into().unwrap()) as usize;
        let v = b.get(4..4 + n).ok_or("cut short")?;
        *b = &b[4 + n..];
        Ok(v)
    }
    let mut out = vec![];
    while !b.is_empty() {
        let name = String::from_utf8(take(&mut b)?.to_vec()).map_err(|e| e.to_string())?;
        let bytes = take(&mut b)?;
        // Only plain names inside the folder.
        let fine = !name.is_empty()
            && !name.starts_with('/')
            && !name.contains('\\')
            && name.split('/').all(|p| !p.is_empty() && p != "." && p != "..");
        if !fine {
            return Err(format!("{name}: not a name for a file in the folder"));
        }
        out.push((name, bytes));
    }
    Ok(out)
}

/// Objects are named by what's in them, so ones already there are left alone; the rest are written whole or not at all.
fn put_folder(folder: &std::path::Path, files: &[(String, &[u8])]) -> std::io::Result<()> {
    for (name, bytes) in files {
        let to = folder.join(name);
        if name.starts_with(".git/objects/") && to.exists() {
            continue;
        }
        std::fs::create_dir_all(to.parent().unwrap())?;
        write(&to, bytes)?;
    }
    std::fs::write(folder.join(MARK), "This folder is kept by Teqli.\n")
}

#[tauri::command]
fn open_link(app: AppHandle, url: String) -> Result<(), String> {
    let ours = [
        "https://teqli.teqpace.com/",
        "https://github.com/teqpace-services/teqli",
    ];
    if !ours.iter().any(|o| url.starts_with(o)) {
        return Err("That link isn't one of Teqli's.".into());
    }
    app.opener()
        .open_url(url, None::<&str>)
        .map_err(|e| e.to_string())
}

#[cfg(feature = "smoke")]
#[tauri::command]
fn smoke_result(app: AppHandle, text: String) {
    println!("smoke: {text}");
    app.exit(if text.starts_with("ok") { 0 } else { 1 });
}

fn main() {
    let builder = tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .manage(Picked::default());

    #[cfg(not(feature = "smoke"))]
    let builder = builder.invoke_handler(tauri::generate_handler![open_teq, save_file, keep_folder, open_link]);
    #[cfg(feature = "smoke")]
    let builder = builder.invoke_handler(tauri::generate_handler![
        open_teq,
        save_file,
        keep_folder,
        open_link,
        smoke_result
    ]);

    builder
        .setup(|app| {
            // No Dock icon, no focus.
            #[cfg(all(feature = "smoke", target_os = "macos"))]
            app.set_activation_policy(tauri::ActivationPolicy::Prohibited);
            let window = WebviewWindowBuilder::new(app, "main", WebviewUrl::default())
                .title("Teqli")
                .inner_size(1320.0, 860.0)
                .min_inner_size(720.0, 520.0)
                // Dropped files go to the page, which knows what to do with them.
                .disable_drag_drop_handler();
            #[cfg(feature = "smoke")]
            let window = window
                .visible(false)
                .focused(false)
                .initialization_script(include_str!("smoke.js"));
            window.build()?;
            // Quit if the page never answers.
            #[cfg(feature = "smoke")]
            {
                let app = app.handle().clone();
                std::thread::spawn(move || {
                    std::thread::sleep(std::time::Duration::from_secs(40));
                    println!("smoke: no answer");
                    app.exit(1);
                });
            }
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("the window couldn't be opened");
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn names_survive_headers() {
        assert_eq!(
            decode("b%E1%BB%8Dt%C3%B3%CC%81n%20100%25.teq.json"),
            "bọtó\u{301}n 100%.teq.json"
        );
        assert_eq!(decode("50%"), "50%");
    }

    #[test]
    fn a_folder_takes_only_names_inside_it() {
        let pack = |names: &[&str]| {
            let mut b = vec![];
            for n in names {
                b.extend((n.len() as u32).to_be_bytes());
                b.extend(n.as_bytes());
                b.extend(2u32.to_be_bytes());
                b.extend(b"hi");
            }
            b
        };
        let fine = pack(&["design.json", ".git/objects/ab/cdef"]);
        assert_eq!(unpack(&fine).unwrap().len(), 2);
        for bad in ["../x", "/etc/x", "a/../../x", "a//b", "a\\b", ""] {
            assert!(unpack(&pack(&[bad])).is_err(), "{bad}");
        }
        assert!(unpack(&fine[..fine.len() - 1]).is_err());

        let dir = std::env::temp_dir().join(format!("teqli-folder-{}", std::process::id()));
        let files = unpack(&fine).unwrap();
        put_folder(&dir, &files).unwrap();
        put_folder(&dir, &files).unwrap();
        assert_eq!(std::fs::read(dir.join(".git/objects/ab/cdef")).unwrap(), b"hi");
        assert!(dir.join(MARK).exists());
        std::fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn saving_replaces_the_file_and_leaves_nothing_behind() {
        let dir = std::env::temp_dir().join(format!("teqli-save-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let file = dir.join("a.teq.json");
        write(&file, b"one").unwrap();
        write(&file, b"two").unwrap();
        assert_eq!(std::fs::read(&file).unwrap(), b"two");
        assert_eq!(std::fs::read_dir(&dir).unwrap().count(), 1);
        std::fs::remove_dir_all(&dir).unwrap();
    }
}
