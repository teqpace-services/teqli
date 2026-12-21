//! A plain C ABI over `teqli-core`.
//!
//! The same functions are the WebAssembly exports (loaded with no glue code,
//! see `demos/web/teqli.js`) and the native library Flutter opens with
//! `dart:ffi`. Header: `include/teqli.h`.
//!
//! Strings go in as (pointer, byte length) of UTF-8. In WebAssembly, get
//! memory for them with `teqli_alloc` and give it back with `teqli_free`.
//! Strings come out through a per-scene buffer: a call returns the length,
//! `teqli_text_ptr` gives the bytes, valid until the next call on that scene.

#![allow(clippy::missing_safety_doc)]

use std::cell::RefCell;
use std::slice;

use teqli_core::{Personality, Scene, OUT_STRIDE};

pub struct Handle {
    scene: Scene,
    text: Vec<u8>,
}

thread_local! {
    static LAST_ERROR: RefCell<Vec<u8>> = const { RefCell::new(Vec::new()) };
}

unsafe fn str_arg<'a>(ptr: *const u8, len: usize) -> Option<&'a str> {
    if ptr.is_null() {
        return if len == 0 { Some("") } else { None };
    }
    std::str::from_utf8(slice::from_raw_parts(ptr, len)).ok()
}

unsafe fn handle<'a>(h: *mut Handle) -> Option<&'a mut Handle> {
    h.as_mut()
}

/// Version of the `.teq` format this runtime reads, e.g. "0.0.1". Returns the length.
#[no_mangle]
pub unsafe extern "C" fn teqli_format_version(out: *mut u8, cap: usize) -> usize {
    let v = teqli_core::FORMAT_VERSION.as_bytes();
    if !out.is_null() && cap >= v.len() {
        std::ptr::copy_nonoverlapping(v.as_ptr(), out, v.len());
    }
    v.len()
}

/// Allocate `len` bytes (for passing strings in from WebAssembly hosts).
#[no_mangle]
pub extern "C" fn teqli_alloc(len: usize) -> *mut u8 {
    let mut v = Vec::<u8>::with_capacity(len.max(1));
    let p = v.as_mut_ptr();
    std::mem::forget(v);
    p
}

#[no_mangle]
pub unsafe extern "C" fn teqli_free(ptr: *mut u8, len: usize) {
    if !ptr.is_null() {
        drop(Vec::from_raw_parts(ptr, 0, len.max(1)));
    }
}

/// Load a `.teq` v0 JSON document. Returns null on failure; then read
/// `teqli_last_error_ptr` / `teqli_last_error_len`.
#[no_mangle]
pub unsafe extern "C" fn teqli_scene_load(json: *const u8, len: usize) -> *mut Handle {
    let result = match str_arg(json, len) {
        Some(text) => Scene::from_json(text).map_err(|e| e.to_string()),
        None => Err("document is not UTF-8".to_string()),
    };
    match result {
        Ok(scene) => Box::into_raw(Box::new(Handle {
            scene,
            text: Vec::new(),
        })),
        Err(e) => {
            LAST_ERROR.with(|l| *l.borrow_mut() = e.into_bytes());
            std::ptr::null_mut()
        }
    }
}

#[no_mangle]
pub extern "C" fn teqli_last_error_ptr() -> *const u8 {
    LAST_ERROR.with(|l| l.borrow().as_ptr())
}

#[no_mangle]
pub extern "C" fn teqli_last_error_len() -> usize {
    LAST_ERROR.with(|l| l.borrow().len())
}

#[no_mangle]
pub unsafe extern "C" fn teqli_scene_free(h: *mut Handle) {
    if !h.is_null() {
        drop(Box::from_raw(h));
    }
}

/// Advance by `dt` seconds. Returns 1 while anything is moving, 0 when the
/// host may stop drawing until the pointer or an input changes.
#[no_mangle]
pub unsafe extern "C" fn teqli_scene_step(h: *mut Handle, dt: f32) -> u32 {
    handle(h).map_or(0, |h| h.scene.step(dt) as u32)
}

/// Run exactly `n` fixed 1/120 s steps.
#[no_mangle]
pub unsafe extern "C" fn teqli_scene_advance_steps(h: *mut Handle, n: u32) {
    if let Some(h) = handle(h) {
        h.scene.advance_steps(n);
    }
}

#[no_mangle]
pub unsafe extern "C" fn teqli_scene_set_pointer(h: *mut Handle, x: f32, y: f32, present: u32) {
    if let Some(h) = handle(h) {
        h.scene.set_pointer(x, y, present != 0);
    }
}

/// Press at (x, y). Returns the number of events waiting.
#[no_mangle]
pub unsafe extern "C" fn teqli_scene_pointer_down(h: *mut Handle, x: f32, y: f32) -> u32 {
    handle(h).map_or(0, |h| h.scene.pointer_down(x, y) as u32)
}

/// The press ended at (x, y): lets go of what was dragged. Returns the number of events waiting.
#[no_mangle]
pub unsafe extern "C" fn teqli_scene_pointer_up(h: *mut Handle, x: f32, y: f32) -> u32 {
    handle(h).map_or(0, |h| h.scene.pointer_up(x, y) as u32)
}

/// The node a press at (x, y) would pick up, or -1. For hosts that share the finger with a scrolling page.
#[no_mangle]
pub unsafe extern "C" fn teqli_scene_draggable_at(h: *mut Handle, x: f32, y: f32) -> i32 {
    let found = handle(h).and_then(|h| h.scene.draggable_at(x, y));
    found.map_or(-1, |i| i as i32)
}

/// Scroll what is under (x, y) by a wheel's movement: the nearest frame, or the screen. 1 if it moved.
#[no_mangle]
pub unsafe extern "C" fn teqli_scene_scroll_by(h: *mut Handle, x: f32, y: f32, dx: f32, dy: f32) -> u32 {
    handle(h).is_some_and(|h| h.scene.scroll_by(x, y, dx, dy)) as u32
}

/// How far a frame has scrolled, in pixels, or the screen for an empty id. NaN when it doesn't scroll.
#[no_mangle]
pub unsafe extern "C" fn teqli_scene_scrolled(h: *mut Handle, id: *const u8, len: usize) -> f32 {
    let Some(h) = handle(h) else { return f32::NAN };
    let id = if len == 0 { Some("") } else { str_arg(id, len) };
    id.and_then(|id| h.scene.scrolled(id)).unwrap_or(f32::NAN)
}

/// 1 while a finger is scrolling something, rather than pressing or dragging.
#[no_mangle]
pub unsafe extern "C" fn teqli_scene_scrolling(h: *mut Handle) -> u32 {
    handle(h).is_some_and(|h| h.scene.scrolling()) as u32
}

/// The node being dragged, or -1.
#[no_mangle]
pub unsafe extern "C" fn teqli_scene_dragged(h: *mut Handle) -> i32 {
    let held = handle(h).and_then(|h| h.scene.dragged());
    held.map_or(-1, |i| i as i32)
}

/// 1 if the node has faded out, so it can't be pressed and shouldn't be focused or read out.
#[no_mangle]
pub unsafe extern "C" fn teqli_scene_node_hidden(h: *mut Handle, node: u32) -> u32 {
    let node = node as usize;
    handle(h).map_or(0, |h| {
        (node < h.scene.node_count() && h.scene.hidden(node)) as u32
    })
}

/// An input's value now (booleans as 0/1), or NaN if the scene has no such input.
#[no_mangle]
pub unsafe extern "C" fn teqli_scene_get_input(
    h: *mut Handle,
    id: *const u8,
    id_len: usize,
) -> f64 {
    match (handle(h), str_arg(id, id_len)) {
        (Some(h), Some(id)) => h.scene.input(id).unwrap_or(f64::NAN),
        _ => f64::NAN,
    }
}

/// Set an input (booleans as 0/1). Returns 0 if the scene has no such input.
#[no_mangle]
pub unsafe extern "C" fn teqli_scene_set_input(
    h: *mut Handle,
    id: *const u8,
    id_len: usize,
    value: f64,
) -> u32 {
    match (handle(h), str_arg(id, id_len)) {
        (Some(h), Some(id)) => h.scene.set_input(id, value) as u32,
        _ => 0,
    }
}

#[no_mangle]
pub unsafe extern "C" fn teqli_scene_node_count(h: *mut Handle) -> u32 {
    handle(h).map_or(0, |h| h.scene.node_count() as u32)
}

/// Index of a node by id, or -1.
#[no_mangle]
pub unsafe extern "C" fn teqli_scene_node_index(
    h: *mut Handle,
    id: *const u8,
    id_len: usize,
) -> i32 {
    match (handle(h), str_arg(id, id_len)) {
        (Some(h), Some(id)) => h.scene.node_index(id).map_or(-1, |i| i as i32),
        _ => -1,
    }
}

/// Floats per node in `teqli_scene_output`.
#[no_mangle]
pub extern "C" fn teqli_output_stride() -> u32 {
    OUT_STRIDE as u32
}

/// `node_count * stride` floats: x, y, scaleX, scaleY, rotation, lookX, lookY,
/// blink, interest, awake, opacity, then fill, stroke and text colour as four
/// floats each, then how much of the words show. Valid until the scene is freed.
#[no_mangle]
pub unsafe extern "C" fn teqli_scene_output(h: *mut Handle) -> *const f32 {
    handle(h).map_or(std::ptr::null(), |h| h.scene.output().as_ptr())
}

#[no_mangle]
pub unsafe extern "C" fn teqli_scene_set_personality(
    h: *mut Handle,
    node: u32,
    energy: f32,
    curiosity: f32,
    shyness: f32,
    playfulness: f32,
    calm: f32,
) -> u32 {
    handle(h).map_or(0, |h| {
        h.scene.set_personality(
            node as usize,
            Personality::new(energy, curiosity, shyness, playfulness, calm),
        ) as u32
    })
}

/// Set a node's personality from a preset name. Returns 0 for an unknown preset.
#[no_mangle]
pub unsafe extern "C" fn teqli_scene_set_preset(
    h: *mut Handle,
    node: u32,
    name: *const u8,
    len: usize,
) -> u32 {
    match (handle(h), str_arg(name, len).and_then(Personality::preset)) {
        (Some(h), Some(p)) => h.scene.set_personality(node as usize, p) as u32,
        _ => 0,
    }
}

/// Write the node's five sliders into `out[0..5]`. Returns 0 for a bad index.
#[no_mangle]
pub unsafe extern "C" fn teqli_scene_get_personality(
    h: *mut Handle,
    node: u32,
    out: *mut f32,
) -> u32 {
    match (handle(h), out.is_null()) {
        (Some(h), false) => match h.scene.personality(node as usize) {
            Some(p) => {
                let o = slice::from_raw_parts_mut(out, 5);
                o.copy_from_slice(&[p.energy, p.curiosity, p.shyness, p.playfulness, p.calm]);
                1
            }
            None => 0,
        },
        _ => 0,
    }
}

/// Write how excited, bored and tired the node is (0 to 1 each) into `out[0..3]`. Returns 0 for a bad index.
#[no_mangle]
pub unsafe extern "C" fn teqli_scene_get_mood(h: *mut Handle, node: u32, out: *mut f32) -> u32 {
    match (handle(h), out.is_null()) {
        (Some(h), false) => match h.scene.mood(node as usize) {
            Some(m) => {
                slice::from_raw_parts_mut(out, 3).copy_from_slice(&[m.excited, m.bored, m.tired]);
                1
            }
            None => 0,
        },
        _ => 0,
    }
}

/// Pop the next event ("nodeId:event") into the scene's text buffer.
/// Returns its length, or 0 when there are none.
#[no_mangle]
pub unsafe extern "C" fn teqli_scene_next_event(h: *mut Handle) -> usize {
    handle(h).map_or(0, |h| match h.scene.next_event() {
        Some(e) => {
            h.text = e.into_bytes();
            h.text.len()
        }
        None => 0,
    })
}

/// A node's current state name into the text buffer. Returns its length.
#[no_mangle]
pub unsafe extern "C" fn teqli_scene_node_state(h: *mut Handle, node: u32) -> usize {
    handle(h).map_or(0, |h| match h.scene.node_state(node as usize) {
        Some(s) => {
            h.text = s.as_bytes().to_vec();
            h.text.len()
        }
        None => 0,
    })
}

#[no_mangle]
pub unsafe extern "C" fn teqli_text_ptr(h: *mut Handle) -> *const u8 {
    handle(h).map_or(std::ptr::null(), |h| h.text.as_ptr())
}

/// Play a timeline from its start. Returns 0 for an unknown id.
#[no_mangle]
pub unsafe extern "C" fn teqli_scene_play(h: *mut Handle, id: *const u8, len: usize) -> u32 {
    match (handle(h), str_arg(id, len)) {
        (Some(h), Some(id)) => h.scene.play(id) as u32,
        _ => 0,
    }
}

/// Stop a timeline and drop what it was doing. Returns 0 for an unknown id.
#[no_mangle]
pub unsafe extern "C" fn teqli_scene_stop(h: *mut Handle, id: *const u8, len: usize) -> u32 {
    match (handle(h), str_arg(id, len)) {
        (Some(h), Some(id)) => h.scene.stop(id) as u32,
        _ => 0,
    }
}

/// Hold a timeline at `t` seconds. Returns 0 for an unknown id.
#[no_mangle]
pub unsafe extern "C" fn teqli_scene_seek(
    h: *mut Handle,
    id: *const u8,
    len: usize,
    t: f32,
) -> u32 {
    match (handle(h), str_arg(id, len)) {
        (Some(h), Some(id)) => h.scene.seek(id, t) as u32,
        _ => 0,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn round_trip_through_the_c_abi() {
        let doc = include_str!("../../../examples/shy-delete.teq.json");
        unsafe {
            let h = teqli_scene_load(doc.as_ptr(), doc.len());
            assert!(!h.is_null());
            assert_eq!(teqli_scene_node_count(h), 2);
            let id = "n_delete";
            let i = teqli_scene_node_index(h, id.as_ptr(), id.len());
            assert_eq!(i, 1);
            let name = "confirmed";
            assert_eq!(teqli_scene_set_input(h, name.as_ptr(), name.len(), 1.0), 1);
            assert_eq!(teqli_scene_get_input(h, name.as_ptr(), name.len()), 1.0);
            assert!(teqli_scene_get_input(h, name.as_ptr(), 2).is_nan());
            assert_eq!(teqli_scene_draggable_at(h, 560.0, 420.0), -1);
            assert_eq!(
                (teqli_scene_dragged(h), teqli_scene_node_hidden(h, 9)),
                (-1, 0)
            );
            teqli_scene_advance_steps(h, 10);
            let out = slice::from_raw_parts(teqli_scene_output(h), 2 * OUT_STRIDE);
            let (x, y) = (out[OUT_STRIDE], out[OUT_STRIDE + 1]);
            assert_eq!(teqli_scene_pointer_down(h, x, y), 1);
            let n = teqli_scene_next_event(h);
            assert_eq!(
                slice::from_raw_parts(teqli_text_ptr(h), n),
                b"n_delete:delete"
            );
            let mut p = [0f32; 5];
            assert_eq!(teqli_scene_get_personality(h, 1, p.as_mut_ptr()), 1);
            assert_eq!(p[2], 0.9);
            teqli_scene_free(h);

            let bad = "{\"format\":\"png\"}";
            assert!(teqli_scene_load(bad.as_ptr(), bad.len()).is_null());
            assert!(teqli_last_error_len() > 0);
        }
    }
}
