//! Rules that copy one input into another, and compare two inputs.

use teqli_core::Scene;

fn scene() -> Scene {
    Scene::from_json(
        r#"{"format":"teq","formatVersion":"0.0.7","board":{"id":"b","width":400,"height":400},
        "inputs":[{"id":"month","type":"number"},{"id":"d1","type":"number","default":5},{"id":"value","type":"number"},
          {"id":"in","type":"number"},{"id":"pick","type":"number"},{"id":"cell","type":"number"}],
        "nodes":[
        {"id":"day","type":"rect","look":{"x":100,"y":100,"width":44,"height":44},
          "behavior":{"rules":[{"when":{"press":true},"then":[{"set":"value","to":{"input":"d1"}},{"set":"in","to":{"input":"month"}},{"set":"cell","to":1},{"set":"pick","to":1}]}]}},
        {"id":"keeper","type":"rect","look":{"x":300,"y":300,"width":10,"height":10},
          "behavior":{"rules":[
            {"when":{"input":"month","is":0},"then":[{"set":"pick","to":0},{"set":"d1","to":5}]},
            {"when":{"input":"month","is":1},"then":[{"set":"pick","to":0},{"set":"d1","to":3}]},
            {"when":{"input":"in","is":{"input":"month"}},"then":[{"set":"pick","to":{"input":"cell"}}]}]}}]}"#,
    )
    .unwrap()
}

fn steps(s: &mut Scene, n: usize) {
    for _ in 0..n {
        s.step(1.0 / 60.0);
    }
}

#[test]
fn a_day_takes_the_number_its_cell_shows_and_stays_chosen_in_its_own_month() {
    let mut s = scene();
    steps(&mut s, 3);
    s.set_input("month", 1.0);
    steps(&mut s, 3);
    assert_eq!(s.input("d1"), Some(3.0));
    s.pointer_down(100.0, 100.0);
    s.pointer_up(100.0, 100.0);
    steps(&mut s, 3);
    // The copy is what the cell showed then: the 3rd, in the second month.
    assert_eq!(
        (s.input("value"), s.input("in"), s.input("pick")),
        (Some(3.0), Some(1.0), Some(1.0))
    );
    s.set_input("month", 0.0);
    steps(&mut s, 3);
    assert_eq!(
        s.input("pick"),
        Some(0.0),
        "another month shows nothing chosen"
    );
    s.set_input("month", 1.0);
    steps(&mut s, 3);
    assert_eq!(
        s.input("pick"),
        Some(1.0),
        "back in its month, it is chosen again"
    );
    assert_eq!(s.input("value"), Some(3.0));
}
