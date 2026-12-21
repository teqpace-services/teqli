//! Frames whose parts scroll, a screen taller than it shows, and what stays put.

use teqli_core::{out, Scene, OUT_STRIDE, SCREEN_SCROLL};

fn scene(board: &str, nodes: &str) -> Scene {
    Scene::from_json(&format!(
        r#"{{"format":"teq","formatVersion":"0.0.7","board":{{"id":"b","width":400,"height":800{board}}},"inputs":[],"nodes":[{nodes}]}}"#
    ))
    .unwrap()
}

fn y(s: &Scene, node: usize) -> f32 {
    s.output()[node * OUT_STRIDE + out::Y]
}

fn near(a: f32, b: f32) {
    assert!((a - b).abs() < 0.5, "{a} isn't {b}");
}

fn events(s: &mut Scene) -> Vec<String> {
    std::iter::from_fn(|| s.next_event()).collect()
}

/// A list 200 tall, showing rows that go down to 400: 200 to scroll. The second row can be pressed.
const LIST: &str = r#"{"id":"list","type":"frame","look":{"x":200,"y":200,"width":300,"height":200},"scroll":"y"},
    {"id":"one","type":"rect","look":{"x":200,"y":150,"width":300,"height":100},"rig":{"parent":"list"}},
    {"id":"two","type":"rect","look":{"x":200,"y":250,"width":300,"height":100},"rig":{"parent":"list"},
     "behavior":{"rules":[{"when":{"press":true},"then":[{"emit":"tap"}]}]}},
    {"id":"last","type":"rect","look":{"x":200,"y":450,"width":300,"height":100},"rig":{"parent":"list"}}"#;

#[test]
fn a_finger_scrolls_a_list_and_it_stops_at_its_ends() {
    let mut s = scene("", LIST);
    assert_eq!(s.scrolled("list"), Some(0.0));
    assert_eq!(
        s.draggable_at(200.0, 200.0),
        Some(0),
        "a finger on a row is held by the list"
    );
    s.pointer_down(200.0, 250.0);
    s.set_pointer(200.0, 200.0, true);
    s.advance_steps(1);
    near(s.scrolled("list").unwrap(), 50.0);
    near(y(&s, 2), 200.0);
    assert_eq!(s.dragged(), Some(0), "the list is what the finger has");
    s.set_pointer(200.0, -400.0, true);
    s.advance_steps(1);
    near(s.scrolled("list").unwrap(), 200.0); // no further than its last row
    near(s.input("list.scroll").unwrap() as f32, 200.0);
    s.pointer_up(200.0, -400.0);
    assert_eq!(
        events(&mut s),
        ["list:scrolled"],
        "and no press, because it scrolled"
    );
}

#[test]
fn a_tap_in_a_list_still_presses() {
    let mut s = scene("", LIST);
    s.pointer_down(200.0, 250.0);
    assert!(
        events(&mut s).is_empty(),
        "the press waits, in case it scrolls"
    );
    s.pointer_up(202.0, 251.0);
    assert_eq!(events(&mut s), ["two:tap"]);
}

#[test]
fn what_has_scrolled_away_cannot_be_pressed() {
    let mut s = scene("", LIST);
    s.set_input("list.scroll", 150.0);
    s.advance_steps(1);
    // The second row is now at 100, above the list, where it isn't shown.
    s.pointer_down(200.0, 90.0);
    s.pointer_up(200.0, 90.0);
    assert!(events(&mut s).is_empty());
}

#[test]
fn a_flick_carries_on_and_slows_down() {
    let mut s = scene("", LIST);
    s.pointer_down(200.0, 280.0);
    for k in 1..=6 {
        s.set_pointer(200.0, 280.0 - 8.0 * k as f32, true);
        s.advance_steps(1);
    }
    let lifted = s.scrolled("list").unwrap();
    s.pointer_up(200.0, 232.0);
    s.advance_steps(30);
    let later = s.scrolled("list").unwrap();
    assert!(later > lifted + 5.0, "it kept going: {lifted} to {later}");
    s.advance_steps(600);
    let rest = s.scrolled("list").unwrap();
    s.advance_steps(60);
    near(s.scrolled("list").unwrap(), rest); // and then it stops
}

#[test]
fn reduced_motion_has_no_flick() {
    let mut s = scene("", LIST);
    s.set_input("reduceMotion", 1.0);
    s.pointer_down(200.0, 280.0);
    for k in 1..=6 {
        s.set_pointer(200.0, 280.0 - 8.0 * k as f32, true);
        s.advance_steps(1);
    }
    s.pointer_up(200.0, 232.0);
    let lifted = s.scrolled("list").unwrap();
    s.advance_steps(60);
    near(s.scrolled("list").unwrap(), lifted);
}

#[test]
fn a_tall_screen_scrolls_and_pinned_things_stay() {
    let nodes = r#"{"id":"card","type":"rect","look":{"x":200,"y":300,"width":300,"height":100}},
        {"id":"tabs","type":"rect","look":{"x":200,"y":360,"width":400,"height":80},"fixed":true},
        {"id":"icon","type":"rect","look":{"x":200,"y":360,"width":20,"height":20},"rig":{"parent":"tabs"}}"#;
    let mut s = scene(r#","scroll":400"#, nodes);
    assert_eq!(s.scrolled(""), Some(0.0));
    s.set_input(SCREEN_SCROLL, 100.0);
    s.advance_steps(1);
    near(y(&s, 0), 200.0); // the card moved up
    near(y(&s, 1), 360.0); // the tabs stayed
    near(y(&s, 2), 360.0); // and so did what is on them
    s.set_input(SCREEN_SCROLL, 9999.0);
    s.advance_steps(1);
    near(y(&s, 0), -100.0); // no further than the bottom of the screen
}

#[test]
fn a_wheel_scrolls_the_list_then_the_screen() {
    let mut s = scene(r#","scroll":400"#, LIST);
    assert!(s.scroll_by(200.0, 200.0, 0.0, 150.0));
    near(s.scrolled("list").unwrap(), 150.0);
    assert!(s.scroll_by(200.0, 200.0, 0.0, 150.0));
    near(s.scrolled("list").unwrap(), 200.0);
    near(s.scrolled("").unwrap(), 0.0);
    assert!(
        s.scroll_by(200.0, 200.0, 0.0, 150.0),
        "the list is at its end, so the screen moves"
    );
    near(s.scrolled("").unwrap(), 150.0);
    // The list went up with the screen, so the point is on the screen now.
    assert!(s.scroll_by(200.0, 200.0, 0.0, -9999.0));
    near(s.scrolled("").unwrap(), 0.0);
    near(s.scrolled("list").unwrap(), 200.0);
    assert!(!s.scroll_by(200.0, 380.0, 0.0, -10.0) || s.scrolled("list").unwrap() < 200.0);
    assert_eq!(
        events(&mut s).first().map(String::as_str),
        Some("list:scrolled")
    );
}

#[test]
fn a_part_dragged_in_a_scrolled_list_stays_under_the_finger() {
    let nodes = r#"{"id":"list","type":"frame","look":{"x":200,"y":200,"width":300,"height":200},"scroll":"y"},
        {"id":"chip","type":"rect","look":{"x":200,"y":250,"width":40,"height":40},"rig":{"parent":"list"},"drag":{"axis":"x"}},
        {"id":"far","type":"rect","look":{"x":200,"y":500,"width":40,"height":40},"rig":{"parent":"list"}}"#;
    let mut s = scene("", nodes);
    s.set_input("list.scroll", 100.0);
    s.advance_steps(1);
    near(y(&s, 1), 150.0);
    s.pointer_down(200.0, 150.0);
    assert_eq!(s.dragged(), Some(1), "the chip, not the list");
    s.set_pointer(260.0, 150.0, true);
    s.advance_steps(2);
    near(s.output()[OUT_STRIDE + out::X], 260.0);
    near(y(&s, 1), 150.0);
    near(s.scrolled("list").unwrap(), 100.0);
}
