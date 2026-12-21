//! # teqli-core
//!
//! The engine behind Teqli: design that comes alive.
//!
//! Load a `.teq` v0 document, then simulate each node's
//! behaviors (idle, attention, follow, avoid, breathe, squash) driven by springs and a
//! five-slider personality, its state looks and its keyframes. The host app draws; the core says where everything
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
pub mod mood;
pub mod motion;
pub mod noise;
pub mod personality;
pub mod scene;

pub use doc::{Document, Feel, FeelKind, LoadError, FORMAT_VERSION};
pub use mood::Mood;
pub use personality::{Personality, Tuning, PRESETS};
pub use scene::{out, Scene, Vec2, BUZZ, DT, OUT_STRIDE, REDUCE_MOTION, SCREEN_SCROLL, SOUND};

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
    fn a_tap_shorter_than_a_frame_still_startles() {
        let mut s = Scene::from_json(DELETE).unwrap();
        let b = s.node_index("n_delete").unwrap();
        let home = pos(&s, b);
        assert_eq!(s.pointer_down(home.x, home.y), 0);
        s.set_pointer(home.x, home.y, false); // lifted before any step ran
        s.advance_steps(30);
        assert!(pos(&s, b).dist(home) > 60.0, "it should jump away");
        s.advance_steps(600);
        assert!(pos(&s, b).dist(home) < 0.5, "and come back");
    }

    const RIG: &str = r##"{"format":"teq","formatVersion":"0.0.2",
      "board":{"id":"b","width":400,"height":400},
      "nodes":[
        {"id":"pupil","type":"ellipse","rig":{"parent":"eye","look":10},"look":{"x":180,"y":180,"width":10,"height":10}},
        {"id":"eye","type":"ellipse","rig":{"parent":"body","blink":true},"look":{"x":180,"y":180,"width":30,"height":30}},
        {"id":"body","type":"ellipse","look":{"x":200,"y":200,"width":120,"height":120},
         "behavior":{"personality":{"preset":"curious"},
           "behaviors":[{"type":"attention"},{"type":"follow","gap":80}],
           "rules":[{"when":{"press":true},"then":[{"pop":1},{"emit":"boop"}]},
                    {"when":{"hover":true},"then":[{"state":"hot"}]}]}}]}"##;

    #[test]
    fn parts_follow_their_parent_and_pupils_look() {
        let mut s = Scene::from_json(RIG).unwrap();
        assert_eq!(
            pos(&s, 1),
            Vec2::new(180.0, 180.0),
            "at rest, parts sit where drawn"
        );
        for i in 0..240 {
            s.set_pointer(380.0 + (i % 2) as f32, 200.0, true);
            s.advance_steps(1);
        }
        let (body, eye, pupil) = (pos(&s, 2), pos(&s, 1), pos(&s, 0));
        assert!(body.x > 210.0);
        assert!(
            (eye - body).dist(Vec2::new(-20.0, -20.0)) < 3.0,
            "{eye:?} {body:?}"
        );
        assert!(pupil.x > eye.x + 5.0, "pupil looks toward the pointer");
    }

    #[test]
    fn press_pops_and_hover_sets_state() {
        let mut s = Scene::from_json(RIG).unwrap();
        assert_eq!(s.pointer_down(200.0, 200.0), 1);
        assert_eq!(s.next_event().as_deref(), Some("body:boop"));
        s.advance_steps(1);
        assert_eq!(s.node_state(2), Some("hot"));
        let mut widest = 0.0f32;
        for _ in 0..60 {
            s.advance_steps(1);
            widest = widest.max(s.output()[2 * OUT_STRIDE + out::SCALE_X]);
        }
        assert!(widest > 1.08, "visible squash: {widest}");
        s.set_pointer(0.0, 0.0, false);
        s.advance_steps(2);
        assert_eq!(s.node_state(2), Some("idle"));
    }

    const MOTION: &str = r##"{"format":"teq","formatVersion":"0.0.3",
      "board":{"id":"b","width":400,"height":400},
      "timelines":[{"id":"intro","duration":1,"autoplay":true},{"id":"spin","duration":0.5},{"id":"pulse","duration":1,"loop":true}],
      "nodes":[
        {"id":"group","type":"group","look":{"x":200,"y":200,"width":100,"height":100,"opacity":0.5},
         "tracks":[{"timeline":"intro","property":"x","keys":[{"t":0,"v":-100,"ease":"linear"},{"t":1,"v":0}]}]},
        {"id":"toggle","type":"rect","rig":{"parent":"group"},"look":{"x":220,"y":200,"width":40,"height":40,"fill":"#000000","opacity":0.5},
         "states":{"on":{"fill":"#ff0000","scale":2,"duration":0.1}},
         "tracks":[{"timeline":"spin","property":"rotation","keys":[{"t":0,"v":0,"ease":"linear"},{"t":0.5,"v":180}]}],
         "behavior":{"rules":[
            {"when":{"press":true},"if":[{"state":"idle"}],"then":[{"state":"on"},{"play":"spin"}]},
            {"when":{"press":true},"if":[{"state":"on"}],"then":[{"state":"idle"},{"stop":"spin"}]}]}}]}"##;

    fn at(s: &Scene, node: usize, value: usize) -> f32 {
        s.output()[node * OUT_STRIDE + value]
    }

    #[test]
    fn timelines_move_groups_and_then_rest() {
        let mut s = Scene::from_json(MOTION).unwrap();
        assert_eq!(
            pos(&s, 1),
            Vec2::new(120.0, 200.0),
            "the group starts 100 left, its part with it"
        );
        s.advance_steps(60);
        assert!((at(&s, 0, out::X) - 150.0).abs() < 0.5);
        assert!(
            (at(&s, 1, out::OPACITY) - 0.25).abs() < 1e-6,
            "opacity multiplies down"
        );
        for _ in 0..90 {
            s.step(1.0 / 60.0);
        }
        assert_eq!(pos(&s, 1), Vec2::new(220.0, 200.0));
        assert!(!s.step(1.0 / 60.0), "asleep once it has played");
        assert!(
            s.play("pulse") && s.step(1.0 / 60.0),
            "a loop keeps it awake"
        );
        assert!(s.stop("pulse"));
        s.advance_steps(2);
        assert!(!s.step(1.0 / 60.0));
        assert!(!s.play("nope"));
        assert!(s.seek("intro", 0.5));
        assert!((at(&s, 0, out::X) - 150.0).abs() < 0.5);
    }

    #[test]
    fn one_press_toggles_once_and_state_looks_blend() {
        let mut s = Scene::from_json(MOTION).unwrap();
        s.advance_steps(130);
        s.pointer_down(220.0, 200.0);
        assert_eq!(
            s.node_state(1),
            Some("on"),
            "the second rule must not undo the first"
        );
        s.advance_steps(7);
        let red = at(&s, 1, out::FILL);
        assert!(red > 0.05 && red < 0.95, "part way: {red}");
        s.advance_steps(120);
        assert_eq!(at(&s, 1, out::FILL), 1.0);
        assert!((at(&s, 1, out::SCALE_X) - 2.0).abs() < 1e-3);
        assert!((at(&s, 1, out::ROTATION) - std::f32::consts::PI).abs() < 1e-3);
        s.pointer_down(220.0, 200.0);
        s.advance_steps(120);
        assert_eq!(s.node_state(1), Some("idle"));
        assert_eq!((at(&s, 1, out::FILL), at(&s, 1, out::ROTATION)), (0.0, 0.0));
    }

    #[test]
    fn reduce_motion_jumps_to_the_end() {
        let mut s = Scene::from_json(MOTION).unwrap();
        s.set_input(REDUCE_MOTION, 1.0);
        s.advance_steps(1);
        assert_eq!(at(&s, 0, out::X), 200.0);
        s.pointer_down(220.0, 200.0);
        s.advance_steps(2);
        assert_eq!(at(&s, 1, out::FILL), 1.0);
    }

    #[test]
    fn bad_tracks_are_refused() {
        for (from, to) in [
            ("\"timeline\":\"spin\"", "\"timeline\":\"gone\""),
            ("\"v\":180", "\"v\":\"far\""),
        ] {
            assert!(Scene::from_json(&MOTION.replace(from, to)).is_err(), "{to}");
        }
    }

    /// A body that slides 100 px when told, with a two-part antenna on top.
    const SWAY: &str = r##"{"format":"teq","formatVersion":"0.0.3",
      "board":{"id":"b","width":400,"height":400}, "inputs":[{"id":"go","type":"boolean"}],
      "nodes":[
        {"id":"body","type":"rect","look":{"x":100,"y":300,"width":80,"height":80},
         "states":{"there":{"x":100,"duration":0.3}},
         "behavior":{"rules":[{"when":{"input":"go","is":true},"then":[{"state":"there"}]}]}},
        {"id":"low","type":"rect","rig":{"parent":"body","sway":0.6},"look":{"x":100,"y":240,"width":10,"height":40}},
        {"id":"top","type":"rect","rig":{"parent":"low","sway":0.8,"hinge":[0,1]},"look":{"x":100,"y":200,"width":10,"height":40}}]}"##;

    #[test]
    fn swinging_parts_lag_then_settle_where_they_were_drawn() {
        let mut s = Scene::from_json(SWAY).unwrap();
        s.advance_steps(5);
        assert!(!s.step(1.0 / 60.0), "asleep until something moves");
        s.set_input("go", 1.0);
        let end = |s: &Scene, i: usize, down: f32| {
            let (p, o) = (pos(s, i), &s.output()[i * OUT_STRIDE..]);
            let (sin, cos) = (o[out::ROTATION].sin(), o[out::ROTATION].cos());
            p + Vec2::new(-sin * down * o[out::SCALE_X], cos * down * o[out::SCALE_Y])
        };
        let (mut behind, mut ahead, mut apart) = (0.0f32, 0.0f32, 0.0f32);
        for _ in 0..600 {
            s.advance_steps(1);
            let lean = pos(&s, 2).x - pos(&s, 0).x;
            behind = behind.min(lean);
            ahead = ahead.max(lean);
            // Hinges hold: the antenna's foot on the body, its tip on its lower half.
            apart = apart.max(end(&s, 1, 20.0).dist(pos(&s, 0) + Vec2::new(0.0, -40.0)));
            apart = apart.max(end(&s, 2, 20.0).dist(end(&s, 1, -20.0)));
        }
        assert!(
            behind < -8.0 && ahead > 8.0,
            "lags, then overshoots: {behind} {ahead}"
        );
        assert!(apart < 0.01, "came apart by {apart}");
        assert!(!s.step(1.0 / 60.0), "asleep again");
        assert_eq!(pos(&s, 2) - pos(&s, 0), Vec2::new(0.0, -100.0));
    }

    #[test]
    fn a_long_tail_calms_down() {
        let mut doc: serde_json::Value = serde_json::from_str(SWAY).unwrap();
        let nodes = doc["nodes"].as_array_mut().unwrap();
        for i in 0..8 {
            let mut n = nodes[2].clone();
            n["id"] = format!("more{i}").into();
            n["rig"]["parent"] = nodes[2 + i]["id"].clone();
            n["look"]["y"] = (160 - 40 * i as i32).into();
            nodes.push(n);
        }
        let mut s = Scene::from_json(&doc.to_string()).unwrap();
        s.set_input("go", 1.0);
        s.advance_steps(120 * 6);
        assert!(!s.step(1.0 / 60.0), "still whipping after six seconds");
    }

    #[test]
    fn swinging_is_the_same_at_any_frame_rate_and_stops_for_reduced_motion() {
        let run = |every: u32, calm: bool| {
            let mut s = Scene::from_json(SWAY).unwrap();
            s.set_input("reduceMotion", calm as u8 as f64);
            s.set_input("go", 1.0);
            let mut most = 0.0f32;
            for _ in 0..60 / every {
                s.advance_steps(every);
                most = most.max(s.output()[2 * OUT_STRIDE + out::ROTATION].abs());
            }
            (s.output().to_vec(), most)
        };
        assert_eq!(run(1, false).0, run(4, false).0);
        assert_eq!(run(1, true).1, 0.0);
    }

    #[test]
    fn bad_rigs_are_refused() {
        let missing = RIG.replace("\"parent\":\"body\"", "\"parent\":\"nobody\"");
        assert!(Scene::from_json(&missing).is_err());
        let looped = RIG.replace("\"parent\":\"body\"", "\"parent\":\"pupil\"");
        assert!(Scene::from_json(&looped).is_err());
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

    #[test]
    fn moods_come_and_go() {
        let json = BLOB.replacen(
            "\"personality\"",
            "\"moods\":{\"excited\":1,\"bored\":1,\"tired\":1},\"personality\"",
            1,
        );
        let mut s = Scene::from_json(&json).unwrap();
        let start = s.tuned(0).unwrap();
        // Left alone for half a minute.
        s.advance_steps(120 * 35);
        let m = s.mood(0).unwrap();
        assert!(m.bored > 0.9 && m.excited == 0.0, "{m:?}");
        assert!(s.tuned(0).unwrap().energy < start.energy - 0.2);
        // Company.
        let p = pos(&s, 0);
        for i in 0..240 {
            s.set_pointer(p.x + 60.0 + (i % 20) as f32, p.y, true);
            s.advance_steps(2);
        }
        for _ in 0..3 {
            let p = pos(&s, 0);
            s.pointer_down(p.x, p.y);
            s.advance_steps(10);
        }
        let m = s.mood(0).unwrap();
        assert!(m.excited > 0.6 && m.bored < 0.1, "{m:?}");
        assert!(s.tuned(0).unwrap().energy > start.energy + 0.2);
        assert_eq!(s.personality(0), Some(start), "the design's own is kept");
        // It wears off.
        s.set_pointer(0.0, 0.0, false);
        s.advance_steps(120 * 25);
        assert!(s.mood(0).unwrap().excited < 0.1);
    }

    #[test]
    fn a_rule_can_wait_for_a_mood() {
        let json = r##"{"format":"teq","formatVersion":"0.0.5","board":{"id":"b","width":100,"height":100},
          "nodes":[{"id":"a","type":"rect","look":{"x":50,"y":50,"width":10,"height":10},
            "states":{"asleep":{"opacity":0.5}},
            "behavior":{"moods":{"bored":1},"rules":[{"when":{"mood":"bored"},"then":[{"state":"asleep"},{"emit":"nodded-off"}]}]}}]}"##;
        let mut s = Scene::from_json(json).unwrap();
        s.advance_steps(120 * 10);
        assert_eq!(s.node_state(0), Some("idle"));
        // Its frame loop must keep running until then, though nothing moves.
        let mut left = 60 * 30;
        while s.step(1.0 / 60.0) && left > 0 {
            left -= 1;
        }
        assert_eq!(s.node_state(0), Some("asleep"));
        assert_eq!(s.next_event().as_deref(), Some("a:nodded-off"));
        assert!(
            Scene::from_json(&json.replace("\"mood\":\"bored\"", "\"mood\":\"hangry\"")).is_err()
        );
    }

    #[test]
    fn changing_personality_does_not_jump() {
        let mut s = Scene::from_json(BLOB).unwrap();
        s.advance_steps(120 * 600);
        let was = pos(&s, 0);
        s.set_personality(0, Personality::preset("nervous").unwrap());
        s.advance_steps(1);
        assert!(pos(&s, 0).dist(was) < 1.0);
    }
}
