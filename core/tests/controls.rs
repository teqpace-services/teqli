//! Dragging, bound values, inputs set from inside, and presses that stop.

use teqli_core::{out, Scene, OUT_STRIDE};

fn scene(inputs: &str, nodes: &str) -> Scene {
    Scene::from_json(&doc("0.0.6", inputs, nodes)).unwrap()
}

fn doc(version: &str, inputs: &str, nodes: &str) -> String {
    format!(
        r#"{{"format":"teq","formatVersion":"{version}","board":{{"id":"b","width":400,"height":400}},"inputs":[{inputs}],"nodes":[{nodes}]}}"#
    )
}

fn at(s: &Scene, node: usize, value: usize) -> f32 {
    s.output()[node * OUT_STRIDE + value]
}

fn near(a: f32, b: f32) {
    assert!((a - b).abs() < 0.5, "{a} isn't {b}");
}

fn events(s: &mut Scene) -> Vec<String> {
    std::iter::from_fn(|| s.next_event()).collect()
}

const VOLUME: &str = r#"{"id":"volume","type":"number","default":0.5}"#;
const KNOB: &str = r#"{"id":"knob","type":"ellipse","look":{"x":0,"y":100,"width":20,"height":20},
    "behavior":{"behaviors":[{"type":"squash"}]},
    "drag":{"axis":"x","within":{"x":90,"y":80,"width":220,"height":40},"input":"volume"EXTRA}}"#;

#[test]
fn a_slider_writes_its_input_and_follows_it() {
    let mut s = scene(VOLUME, &KNOB.replace("EXTRA", ""));
    near(at(&s, 0, out::X), 200.0); // starts where the input says
    s.pointer_down(205.0, 100.0);
    assert_eq!(s.dragged(), Some(0));
    // The pointer goes far off the node, and off its axis. The node stays on the track.
    s.set_pointer(255.0, 390.0, true);
    s.advance_steps(60);
    near(at(&s, 0, out::X), 250.0);
    near(at(&s, 0, out::Y), 100.0);
    assert!((s.input("volume").unwrap() - 0.75).abs() < 1e-3);
    s.set_pointer(900.0, 100.0, true);
    s.advance_steps(60);
    assert_eq!(s.input("volume"), Some(1.0));
    s.pointer_up(900.0, 100.0);
    assert_eq!(events(&mut s), ["knob:picked", "knob:dropped"]);
    s.advance_steps(240);
    near(at(&s, 0, out::X), 300.0);
    // The app moves it: it springs there, without jumping.
    s.set_input("volume", 0.0);
    s.advance_steps(3);
    assert!(at(&s, 0, out::X) > 200.0);
    s.advance_steps(480);
    near(at(&s, 0, out::X), 100.0);
    assert!(!s.step(1.0 / 60.0), "asleep again");
}

#[test]
fn steps_back_and_staying_put() {
    let mut s = scene(VOLUME, &KNOB.replace("EXTRA", r#","steps":5"#));
    s.pointer_down(200.0, 100.0);
    s.set_pointer(262.0, 100.0, true);
    s.advance_steps(5);
    s.pointer_up(262.0, 100.0);
    assert_eq!(s.input("volume"), Some(0.75)); // exactly, so a rule can ask for it
    s.advance_steps(480);
    near(at(&s, 0, out::X), 250.0);

    let mut s = scene(VOLUME, &KNOB.replace("EXTRA", r#","back":true"#));
    s.pointer_down(200.0, 100.0);
    s.set_pointer(290.0, 100.0, true);
    s.advance_steps(30);
    near(at(&s, 0, out::X), 290.0);
    s.set_pointer(0.0, 0.0, false); // a finger that is gone lets go too
    assert_eq!((s.dragged(), s.input("volume")), (None, Some(0.5)));
    s.advance_steps(480);
    near(at(&s, 0, out::X), 200.0);

    let mut s = scene(
        "",
        r#"{"id":"card","type":"rect","look":{"x":100,"y":100,"width":50,"height":50},"drag":{}}"#,
    );
    s.pointer_down(110.0, 110.0);
    s.set_pointer(310.0, 210.0, true);
    s.advance_steps(60);
    s.pointer_up(310.0, 210.0);
    s.advance_steps(480);
    near(at(&s, 0, out::X), 300.0);
    near(at(&s, 0, out::Y), 200.0);
}

#[test]
fn a_tap_presses_and_a_drag_does_not() {
    let card = r#"{"id":"under","type":"rect","look":{"x":100,"y":100,"width":90,"height":90},"drag":{}},
        {"id":"card","type":"rect","look":{"x":100,"y":100,"width":50,"height":50},"drag":{},
         "behavior":{"rules":[{"when":{"press":true},"then":[{"emit":"tap"}]}]}}"#;
    let mut s = scene("", card);
    s.pointer_down(100.0, 100.0);
    assert_eq!(events(&mut s), ["card:picked"]); // only the one in front, and no press yet
    s.pointer_up(103.0, 100.0);
    assert_eq!(events(&mut s), ["card:dropped", "card:tap"]);
    s.pointer_down(100.0, 100.0);
    s.set_pointer(140.0, 100.0, true);
    s.set_pointer(100.0, 100.0, true); // there and back is still a drag
    s.pointer_up(100.0, 100.0);
    assert_eq!(events(&mut s), ["card:picked", "card:dropped"]);
}

#[test]
fn a_part_drags_in_its_parents_space() {
    let mut s = scene(
        "",
        r#"{"id":"tray","type":"rect","look":{"x":200,"y":200,"width":100,"height":100},"states":{"idle":{"rotation":90,"scale":2}}},
           {"id":"part","type":"rect","rig":{"parent":"tray"},"look":{"x":220,"y":200,"width":20,"height":20},"drag":{}},
           {"id":"label","type":"rect","rig":{"parent":"part"},"look":{"x":220,"y":200,"width":4,"height":4}}"#,
    );
    s.advance_steps(120);
    near(at(&s, 1, out::X), 200.0);
    near(at(&s, 1, out::Y), 240.0);
    s.pointer_down(203.0, 243.0);
    s.set_pointer(153.0, 163.0, true);
    s.advance_steps(60);
    near(at(&s, 1, out::X), 150.0);
    near(at(&s, 1, out::Y), 160.0);
    s.pointer_up(153.0, 163.0);
    s.advance_steps(480);
    near(at(&s, 1, out::X), 150.0);
    // What's attached to it came along and stays with it.
    near(at(&s, 2, out::X), 150.0);
    near(at(&s, 2, out::Y), 160.0);
}

#[test]
fn held_things_do_not_run_away_and_reduced_motion_jumps() {
    let shy = r#"{"id":"a","type":"rect","look":{"x":100,"y":100,"width":40,"height":40},"drag":{"back":true},
        "behavior":{"personality":{"preset":"shy"},"behaviors":[{"type":"avoid"},{"type":"idle"},{"type":"squash"}]}}"#;
    let mut s = scene("", shy);
    s.pointer_down(100.0, 100.0);
    s.set_pointer(200.0, 100.0, true);
    s.advance_steps(60);
    near(at(&s, 0, out::X), 200.0);

    let mut s = scene("", shy);
    s.set_input("reduceMotion", 1.0);
    s.pointer_down(100.0, 100.0);
    s.set_pointer(200.0, 100.0, true);
    s.advance_steps(1);
    near(at(&s, 0, out::X), 200.0);
    s.pointer_up(200.0, 100.0);
    s.set_pointer(200.0, 100.0, false);
    s.advance_steps(1);
    near(at(&s, 0, out::X), 100.0);
}

#[test]
fn bound_values_ease_clamp_and_sleep() {
    let bar = r#"{"id":"bar","type":"rect","look":{"x":200,"y":100,"width":200,"height":10,"opacity":0.5},"bind":[
        {"input":"volume","property":"x","from":[0,1],"to":[-200,0]},
        {"input":"volume","property":"rotation","from":[1,0],"to":[0,90],"time":0},
        {"input":"volume","property":"opacity","from":[0,1],"to":[0,1],"time":0}]}"#;
    let mut s = scene(VOLUME, bar);
    near(at(&s, 0, out::X), 100.0); // at its place from the first frame
    s.set_input("volume", 0.25); // also when the app says so before it starts
    s.advance_steps(0);
    near(at(&s, 0, out::X), 50.0);
    for _ in 0..4 {
        s.step(1.0 / 60.0);
    }
    assert!(!s.step(1.0 / 60.0));
    s.set_input("volume", 7.0);
    s.advance_steps(1);
    let first = at(&s, 0, out::X);
    assert!(first > 50.0 && first < 60.0, "{first}");
    near(at(&s, 0, out::ROTATION), 0.0);
    assert_eq!(at(&s, 0, out::OPACITY), 0.5);
    s.advance_steps(35);
    assert!(
        (at(&s, 0, out::X) - 200.0).abs() < 4.0,
        "about there after 0.3 s"
    );
    s.advance_steps(60);
    assert_eq!(at(&s, 0, out::X), 200.0);
    assert!(!s.step(1.0 / 60.0), "asleep again");
    s.set_input("reduceMotion", 1.0);
    s.set_input("volume", f64::NAN);
    s.advance_steps(1);
    assert_eq!(at(&s, 0, out::X), 0.0);
    assert!(Scene::from_json(&doc("0.0.6", "", &bar.replace("\"rotation\"", "\"fill\""))).is_err());
}

const OPEN: &str =
    r#"{"id":"open","type":"boolean","default":false},{"id":"n","type":"number","default":0}"#;

#[test]
fn rules_set_inputs_one_step_later() {
    let mut s = scene(
        OPEN,
        r#"{"id":"btn","type":"rect","look":{"x":50,"y":50,"width":40,"height":40},
            "behavior":{"rules":[{"when":{"press":true},"then":[{"set":"open","to":"flip"},{"set":"n","by":2},{"set":"nope","to":1}]}]}},
           {"id":"sheet","type":"rect","look":{"x":200,"y":200,"width":40,"height":40},
            "behavior":{"rules":[{"when":{"input":"open","is":true},"then":[{"state":"open"},{"set":"n","by":10}]}]}}"#,
    );
    s.pointer_down(50.0, 50.0);
    assert_eq!(s.input("open"), Some(0.0));
    s.advance_steps(1);
    assert_eq!((s.input("open"), s.input("n")), (Some(1.0), Some(2.0)));
    assert_eq!(s.node_state(1), Some("open"));
    assert_eq!(events(&mut s), ["btn:changed", "btn:changed"]);
    s.advance_steps(5);
    assert_eq!(s.input("n"), Some(12.0)); // once, when it starts to hold
    s.pointer_down(50.0, 50.0);
    s.advance_steps(5);
    assert_eq!((s.input("open"), s.input("n")), (Some(0.0), Some(14.0)));
}

#[test]
fn a_set_can_wait_and_waits_again() {
    let toast = r#"{"id":"toast","type":"rect","look":{"x":50,"y":50,"width":40,"height":40},
        "behavior":{"rules":[{"when":{"input":"open","is":true},"then":[{"state":"open"},{"set":"open","to":false,"after":4}]}]}}"#;
    let mut s = scene(OPEN, toast);
    s.set_input("open", 1.0);
    // A host stops its frames when `step` says nothing is left to do, so it has to say there is.
    let mut t = 0;
    while s.step(1.0 / 60.0) {
        t += 1;
        assert!(t < 400);
    }
    assert!((240..270).contains(&t), "{t} frames");
    assert_eq!(s.input("open"), Some(0.0));
    assert_eq!(events(&mut s), ["toast:changed"]);
    // Closed and opened again half way: four seconds from then.
    s.set_input("open", 1.0);
    s.advance_steps(240);
    s.set_input("open", 0.0);
    s.advance_steps(1);
    s.set_input("open", 1.0);
    s.advance_steps(470);
    assert_eq!(s.input("open"), Some(1.0));
    s.advance_steps(20);
    assert_eq!(s.input("open"), Some(0.0));
}

const PRESS: &str = r#""behavior":{"rules":[{"when":{"press":true},"then":[{"emit":"hit"}]}]}"#;

#[test]
fn a_dialog_keeps_presses_from_what_is_behind_it() {
    let nodes = format!(
        r#"{{"id":"back","type":"rect","look":{{"x":100,"y":100,"width":200,"height":200}},{PRESS}}},
           {{"id":"dialog","type":"rect","look":{{"x":100,"y":100,"width":100,"height":100}},"stops":true,
             "states":{{"shut":{{"opacity":0,"duration":0}}}},
             "behavior":{{"rules":[{{"when":{{"input":"open","is":false}},"then":[{{"state":"shut"}}]}}]}}}},
           {{"id":"ok","type":"rect","rig":{{"parent":"dialog"}},"look":{{"x":100,"y":100,"width":40,"height":40}},{PRESS}}},
           {{"id":"front","type":"rect","look":{{"x":100,"y":100,"width":20,"height":20}},{PRESS}}}"#
    );
    let mut s = scene(OPEN, &nodes);
    let mut hits = |open: f64, x: f32| {
        s.set_input("open", open);
        s.advance_steps(3);
        s.pointer_down(x, 100.0);
        s.pointer_up(x, 100.0);
        events(&mut s)
    };
    assert_eq!(hits(1.0, 100.0), ["front:hit", "ok:hit"]);
    assert!(hits(1.0, 140.0).is_empty());
    assert_eq!(hits(1.0, 170.0), ["back:hit"]);
    // Shut: it stops nothing, and its own button can't be pressed.
    assert_eq!(hits(0.0, 100.0), ["front:hit", "back:hit"]);
    // A file from before this rule still presses what has faded out.
    let mut old = Scene::from_json(&doc("0.0.5", OPEN, &nodes)).unwrap();
    old.advance_steps(3);
    old.pointer_down(100.0, 100.0);
    assert_eq!(events(&mut old), ["front:hit", "ok:hit", "back:hit"]);
}

#[test]
fn designed_see_through_nodes_still_press() {
    let nodes = format!(
        r#"{{"id":"spot","type":"rect","look":{{"x":100,"y":100,"width":50,"height":50,"opacity":0}},{PRESS}}}"#
    );
    let mut s = scene("", &nodes);
    s.pointer_down(100.0, 100.0);
    assert_eq!(events(&mut s), ["spot:hit"]);
}

#[test]
fn the_same_hands_make_the_same_frames() {
    let nodes = format!(
        r#"{},{{"id":"fill","type":"rect","look":{{"x":200,"y":200,"width":200,"height":10}},"bind":[{{"input":"volume","property":"x","from":[0,1],"to":[-200,0]}}],
        "behavior":{{"behaviors":[{{"type":"idle"}}],"rules":[{{"when":{{"input":"volume","is":1}},"then":[{{"set":"volume","to":0,"after":0.5}}]}}]}}}}"#,
        KNOB.replace("EXTRA", r#","steps":3"#)
    );
    // Once in single steps and once in frames of four.
    let run = |chunk: u32| {
        let mut s = scene(VOLUME, &nodes);
        let mut frames = Vec::new();
        for i in 0..120 {
            match i {
                10 => drop(s.pointer_down(200.0, 100.0)),
                20 => s.set_pointer(290.0, 120.0, true),
                40 => drop(s.pointer_up(296.0, 120.0)),
                _ => {}
            }
            for _ in 0..4 / chunk {
                s.advance_steps(chunk);
            }
            frames.extend(s.output().iter().map(|v| v.to_bits()));
        }
        assert_eq!(s.input("volume"), Some(0.0));
        frames
    };
    assert!(run(1) == run(4) && run(1) == run(1));
}

/// Files from earlier versions move exactly as they did: these sums were made by the core of the time, or before anything about moving changed.
#[test]
fn old_files_move_as_they_did() {
    for (file, sum) in [
        ("0.0.1.teq.json", 0x74d1ff0e0106a230),
        ("0.0.2.teq.json", 0x4e255acddfa04da),
        ("0.0.3.teq.json", 0x9e28a206fcbbb694),
        ("0.0.4.teq.json", 0x14e2deb2d2d7c39d),
        ("0.0.5-project.teq.json", 0xf3631dabb137dcfd),
        ("0.0.6-fields.teq.json", 0xb76d70660fecc465),
        ("0.0.7-scrolling.teq.json", 0x10eae2b408423bd9),
    ] {
        let path = format!("{}/../spec/compat/{file}", env!("CARGO_MANIFEST_DIR"));
        let mut s = Scene::from_json(&std::fs::read_to_string(path).unwrap()).unwrap();
        assert_eq!(play(&mut s), sum, "{file}");
    }
}

fn play(s: &mut Scene) -> u64 {
    let mut sum = 0xcbf2_9ce4_8422_2325u64;
    for i in 0..600u32 {
        if i % 7 == 0 {
            s.set_pointer((i * 37 % 800) as f32, (i * 53 % 560) as f32, i % 5 != 0);
        }
        if i % 90 == 45 {
            s.pointer_down((i * 11 % 800) as f32, (i * 29 % 560) as f32);
        }
        s.advance_steps(2);
        // The sums were made when a layer had 23 numbers. Those still move the same; what came after is new.
        for node in s.output().chunks(OUT_STRIDE) {
            for v in &node[..23] {
                sum = (sum ^ v.to_bits() as u64).wrapping_mul(0x100_0000_01b3);
            }
            assert_eq!(node[out::WRITE], 1.0, "old files show all their words");
        }
    }
    sum
}

/// Twenty living things with everything on. A step has to stay far under a millisecond.
#[test]
fn twenty_living_things_are_cheap() {
    let nodes: Vec<String> = (0..20)
        .map(|i| {
            format!(
                r#"{{"id":"n{i}","type":"rect","look":{{"x":{},"y":200,"width":20,"height":20}},
                "bind":[{{"input":"volume","property":"scale","from":[0,1],"to":[0.5,1]}}],
                "behavior":{{"behaviors":[{{"type":"idle"}},{{"type":"breathe"}},{{"type":"squash"}}]}}}}"#,
                i * 20
            )
        })
        .collect();
    let mut s = scene(VOLUME, &nodes.join(","));
    const STEPS: u32 = 12_000;
    let start = std::time::Instant::now();
    for i in 0..STEPS / 60 {
        s.set_input("volume", (i % 2) as f64);
        s.advance_steps(60);
    }
    let each = start.elapsed().as_secs_f64() * 1e6 / STEPS as f64;
    println!("{each:.1} µs a step");
    // Unoptimised builds and busy machines get some room.
    assert!(
        each < if cfg!(debug_assertions) {
            1000.0
        } else {
            250.0
        },
        "{each} µs"
    );
}

#[test]
fn what_waits_to_be_shown_is_hidden_from_the_start() {
    let node = r#"{"id":"dialog","type":"rect","stops":true,"look":{"x":200,"y":200,"width":400,"height":400},"states":{"idle":{"opacity":0},"open":{}},
        "behavior":{"rules":[{"when":{"input":"ask","is":true},"then":[{"state":"open"}]}]}}"#;
    let ask = r#"{"id":"ask","type":"boolean","default":false}"#;
    let mut s = scene(ask, node);
    assert_eq!(at(&s, 0, out::OPACITY), 0.0);
    s.advance_steps(1);
    assert_eq!(at(&s, 0, out::OPACITY), 0.0);
    s.set_input("ask", 1.0);
    s.advance_steps(60);
    assert_eq!(at(&s, 0, out::OPACITY), 1.0);
    // Files from before start as they always have.
    let old = Scene::from_json(&doc("0.0.5", ask, node)).unwrap();
    assert_eq!(at(&old, 0, out::OPACITY), 1.0);
}
