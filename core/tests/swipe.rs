//! Swipes: a finger swept across a node, one way.

use teqli_core::Scene;

fn scene(screen_scrolls: bool) -> Scene {
    let tall = if screen_scrolls {
        r#","scroll":600"#
    } else {
        ""
    };
    Scene::from_json(&format!(
        r#"{{"format":"teq","formatVersion":"0.0.7","board":{{"id":"b","width":400,"height":400{tall}}},
        "inputs":[{{"id":"card","type":"number","default":1}}],"nodes":[
        {{"id":"far","type":"rect","look":{{"x":200,"y":900,"width":10,"height":10}}}},
        {{"id":"cards","type":"rect","look":{{"x":200,"y":200,"width":300,"height":200}},
          "behavior":{{"rules":[
            {{"when":{{"swipe":"left"}},"if":[{{"input":"card","is":1}}],"then":[{{"set":"card","to":2}},{{"emit":"on"}}]}},
            {{"when":{{"swipe":"left"}},"if":[{{"input":"card","is":2}}],"then":[{{"set":"card","to":3}},{{"emit":"on"}}]}},
            {{"when":{{"swipe":"right"}},"then":[{{"set":"card","by":-1}},{{"emit":"back"}}]}},
            {{"when":{{"press":true}},"then":[{{"emit":"pressed"}}]}}]}}}}]}}"#
    ))
    .unwrap()
}

fn sweep(s: &mut Scene, from: (f32, f32), to: (f32, f32)) -> Vec<String> {
    s.pointer_down(from.0, from.1);
    for k in 1..=4 {
        let f = k as f32 / 4.0;
        s.set_pointer(
            from.0 + (to.0 - from.0) * f,
            from.1 + (to.1 - from.1) * f,
            true,
        );
        s.step(1.0 / 60.0);
    }
    s.pointer_up(to.0, to.1);
    s.step(1.0 / 60.0);
    std::iter::from_fn(|| s.next_event())
        .filter(|e| !e.ends_with(":changed"))
        .collect()
}

#[test]
fn a_swipe_runs_its_rules_once_and_only_its_way() {
    let mut s = scene(false);
    // A press still runs on the way down; the swipe answers on the way up.
    assert_eq!(
        sweep(&mut s, (300.0, 200.0), (150.0, 210.0)),
        ["cards:pressed", "cards:on"]
    );
    assert_eq!(s.input("card"), Some(2.0));
    assert_eq!(
        sweep(&mut s, (300.0, 200.0), (150.0, 210.0)),
        ["cards:pressed", "cards:on"]
    );
    assert_eq!(s.input("card"), Some(3.0));
    // Nothing answers a third swipe left: the rules only go up to 3.
    assert_eq!(
        sweep(&mut s, (300.0, 200.0), (150.0, 210.0)),
        ["cards:pressed"]
    );
    assert_eq!(
        sweep(&mut s, (100.0, 200.0), (250.0, 200.0)),
        ["cards:pressed", "cards:back"]
    );
    assert_eq!(s.input("card"), Some(2.0));
}

#[test]
fn too_short_or_too_slanted_is_not_a_swipe() {
    let mut s = scene(false);
    assert_eq!(
        sweep(&mut s, (300.0, 200.0), (270.0, 200.0)),
        ["cards:pressed"]
    );
    assert_eq!(
        sweep(&mut s, (300.0, 150.0), (230.0, 250.0)),
        ["cards:pressed"]
    );
    assert_eq!(s.input("card"), Some(1.0));
}

#[test]
fn a_page_that_scrolls_up_and_down_still_lets_cards_swipe_sideways() {
    let mut s = scene(true);
    let got = sweep(&mut s, (300.0, 200.0), (150.0, 205.0));
    assert!(got.contains(&"cards:on".to_string()), "{got:?}");
    assert_eq!(s.input("card"), Some(2.0));
    // Scrolling the page is not a swipe.
    let got = sweep(&mut s, (200.0, 300.0), (200.0, 120.0));
    assert!(!got.iter().any(|e| e.starts_with("cards:on")), "{got:?}");
}
