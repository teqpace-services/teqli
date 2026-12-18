//! # teqli-core
//!
//! The engine behind Teqli: design that comes alive.
//!
//! Phase 0 scope: load a `.teq` v0 document, then simulate each node's
//! behaviors (idle, attention, follow, avoid, squash) driven by springs and a
//! five-slider personality. The host app draws; the core says where everything
//! is, how it's squashed and where its eyes look.
//!
//! ```
//! use teqli_core::Scene;
//! let mut scene = Scene::from_json(include_str!("../../examples/curious-blob.teq.json")).unwrap();
//! scene.set_pointer(500.0, 300.0, true);
//! scene.step(1.0 / 60.0);
//! let blob = &scene.output()[0..teqli_core::OUT_STRIDE];
//! assert!(blob[teqli_core::out::X] > 0.0);
//! ```

pub mod doc;
pub mod noise;
pub mod personality;
pub mod scene;

pub use doc::{Document, LoadError, FORMAT_VERSION};
pub use personality::{Personality, Tuning, PRESETS};
pub use scene::{out, Scene, Vec2, DT, OUT_STRIDE, REDUCE_MOTION};

#[cfg(test)]
mod tests {
    use super::*;

    const BLOB: &str = include_str!("../../examples/curious-blob.teq.json");
    const DELETE: &str = include_str!("../../examples/shy-delete.teq.json");

    fn pos(s: &Scene, i: usize) -> Vec2 {
        let o = &s.output()[i * OUT_STRIDE..];
        Vec2::new(o[out::X], o[out::Y])
    }

    #[test]
    fn examples_load() {
        Scene::from_json(BLOB).unwrap();
        Scene::from_json(DELETE).unwrap();
    }

    #[test]
    fn rejects_bad_files() {
        assert!(Scene::from_json("{}").is_err());
        let newer = BLOB.replace("\"0.0.1\"", "\"0.9.0\"");
        assert!(matches!(
            Scene::from_json(&newer),
            Err(LoadError::TooNew(_))
        ));
        let dup = DELETE.replace("n_modal", "n_delete");
        assert!(Scene::from_json(&dup).is_err());
    }

    #[test]
    fn same_inputs_same_frames() {
        let run = || {
            let mut s = Scene::from_json(BLOB).unwrap();
            for i in 0..600 {
                let t = i as f32 / 120.0;
                s.set_pointer(
                    400.0 + 200.0 * t.sin(),
                    280.0 + 120.0 * (t * 1.7).cos(),
                    i > 30,
                );
                s.advance_steps(1);
            }
            s.output().to_vec()
        };
        let (a, b) = (run(), run());
        assert_eq!(
            a.iter().map(|f| f.to_bits()).collect::<Vec<_>>(),
            b.iter().map(|f| f.to_bits()).collect::<Vec<_>>()
        );
    }

    #[test]
    fn curious_blob_comes_closer_and_looks() {
        let mut s = Scene::from_json(BLOB).unwrap();
        let start = pos(&s, 0);
        let pointer = Vec2::new(620.0, 300.0);
        for i in 0..240 {
            // keep the pointer moving a little so the blob doesn't get bored
            s.set_pointer(pointer.x + (i % 2) as f32, pointer.y, true);
            s.advance_steps(1);
        }
        let p = pos(&s, 0);
        assert!(
            p.dist(pointer) < start.dist(pointer) - 40.0,
            "blob should approach: {p:?}"
        );
        assert!(s.output()[out::LOOK_X] > 0.3, "eyes should look right");
        assert!(s.output()[out::INTEREST] > 0.9);
    }

    #[test]
    fn blob_gets_bored_when_pointer_sits_still() {
        let mut s = Scene::from_json(BLOB).unwrap();
        s.set_pointer(560.0, 300.0, true);
        s.advance_steps(120);
        assert!(s.output()[out::INTEREST] > 0.5);
        s.advance_steps(120 * 12);
        assert!(s.output()[out::INTEREST] < 0.1, "should lose interest");
    }

    #[test]
    fn shy_button_dodges_and_stays_inside() {
        let mut s = Scene::from_json(DELETE).unwrap();
        let b = s.node_index("n_delete").unwrap();
        let home = pos(&s, b);
        // Chase the button around for 4 seconds.
        for i in 0..480 {
            let target = pos(&s, b);
            let ptr = if i < 10 { home } else { target.lerp(home, 0.3) };
            s.set_pointer(ptr.x, ptr.y, true);
            s.advance_steps(1);
            let p = pos(&s, b);
            assert!(
                (216.0 - 0.5..=584.0 + 0.5).contains(&p.x),
                "x out of bounds: {p:?}"
            );
            assert!(
                (302.0 - 0.5..=432.0 + 0.5).contains(&p.y),
                "y out of bounds: {p:?}"
            );
        }
        // A fast hand (up to 600 px/s) chasing it rarely lands on it.
        let mut ptr = Vec2::new(230.0, 310.0);
        let mut caught = 0;
        for _ in 0..600 {
            let p = pos(&s, b);
            let step = (p - ptr).len().min(5.0);
            ptr = ptr + (p - ptr).norm_or(Vec2::ZERO) * step;
            s.set_pointer(ptr.x, ptr.y, true);
            s.advance_steps(1);
            let p = pos(&s, b);
            if (ptr.x - p.x).abs() < 60.0 && (ptr.y - p.y).abs() < 22.0 {
                caught += 1;
            }
        }
        assert!(caught < 120, "pointer was on the button {caught}/600 steps");
        // Pointer leaves: it peeks back home.
        s.set_pointer(0.0, 0.0, false);
        s.advance_steps(600);
        assert!(pos(&s, b).dist(home) < 0.5);
    }

    #[test]
    fn sleeps_when_settled_without_breathing() {
        let still = DELETE.replace("{ \"type\": \"breathe\" },", "");
        assert_ne!(still, DELETE);
        let mut s = Scene::from_json(&still).unwrap();
        s.advance_steps(600);
        assert!(!s.step(1.0 / 60.0), "should be asleep when settled");
    }

    #[test]
    fn breathes_at_rest_and_holds_its_breath_when_startled() {
        let mut s = Scene::from_json(DELETE).unwrap();
        let b = s.node_index("n_delete").unwrap();
        let home = pos(&s, b);
        s.advance_steps(240);
        let (mut lo, mut hi) = (f32::MAX, f32::MIN);
        for _ in 0..600 {
            s.advance_steps(1);
            let h = s.output()[b * OUT_STRIDE + out::SCALE_Y];
            lo = lo.min(h);
            hi = hi.max(h);
        }
        assert!(lo < 1.005 && hi > 1.05, "one full breath: {lo}..{hi}");
        assert!(pos(&s, b).dist(home) < 0.5, "breathing does not move it");
        assert!(s.step(1.0 / 60.0), "breathing keeps it awake");

        s.set_pointer(home.x, home.y, true);
        s.advance_steps(180);
        for _ in 0..600 {
            s.advance_steps(1);
            let h = s.output()[b * OUT_STRIDE + out::SCALE_Y];
            assert!((h - 1.0).abs() < 0.01, "still breathing while hiding: {h}");
        }

        s.set_input(REDUCE_MOTION, 1.0);
        s.advance_steps(10);
        assert_eq!(s.output()[b * OUT_STRIDE + out::SCALE_Y], 1.0);
    }

    #[test]
    fn cornered_button_breaks_out() {
        let mut s = Scene::from_json(DELETE).unwrap();
        let b = s.node_index("n_delete").unwrap();
        // Herd it into the right-hand corner, then park the pointer next to it.
        for i in 0..240 {
            s.set_pointer(380.0 + i as f32, 400.0, true);
            s.advance_steps(1);
        }
        let p = pos(&s, b);
        s.set_pointer(p.x - 40.0, p.y - 20.0, true);
        s.advance_steps(120);
        let ptr = Vec2::new(p.x - 40.0, p.y - 20.0);
        assert!(
            pos(&s, b).dist(ptr) > 90.0,
            "still cornered at {:?}",
            pos(&s, b)
        );
    }

    #[test]
    fn confirmed_stops_dodging_and_press_emits() {
        let mut s = Scene::from_json(DELETE).unwrap();
        let b = s.node_index("n_delete").unwrap();
        let home = pos(&s, b);
        assert_eq!(s.pointer_down(home.x, home.y), 0, "not ready: no event");
        assert!(s.set_input("confirmed", 1.0));
        s.set_pointer(home.x, home.y, true);
        s.advance_steps(240);
        assert!(
            pos(&s, b).dist(home) < 1.0,
            "should stay put once confirmed"
        );
        assert_eq!(s.node_state(b), Some("ready"));
        assert_eq!(s.pointer_down(home.x, home.y), 1);
        assert_eq!(s.next_event().as_deref(), Some("n_delete:delete"));
        assert_eq!(s.next_event(), None);
        // Untyping DELETE makes it shy again.
        s.set_input("confirmed", 0.0);
        s.advance_steps(120);
        assert_eq!(s.node_state(b), Some("idle"));
        assert!(pos(&s, b).dist(home) > 40.0);
    }

    #[test]
    fn reduce_motion_is_instant_and_still() {
        let mut s = Scene::from_json(DELETE).unwrap();
        let b = s.node_index("n_delete").unwrap();
        let home = pos(&s, b);
        s.set_input(REDUCE_MOTION, 1.0);
        s.set_pointer(home.x, home.y, true);
        s.advance_steps(60);
        assert_eq!(pos(&s, b), home, "no dodging with reduce-motion");
        assert!(!s.step(1.0 / 60.0));
    }

    #[test]
    fn personality_changes_live() {
        let mut s = Scene::from_json(BLOB).unwrap();
        s.set_personality(0, Personality::preset("sleepy").unwrap());
        assert_eq!(s.personality(0), Personality::preset("sleepy"));
        assert!(!s.set_personality(9, Personality::default()));
    }
}
