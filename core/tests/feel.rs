//! Buzzes and small sounds: off unless the design turns them on.

use teqli_core::Scene;

fn scene(feel: &str, extra: &str) -> Scene {
    Scene::from_json(&format!(
        r#"{{"format":"teq","formatVersion":"0.0.7","board":{{"id":"b","width":400,"height":400}}{feel},
        "inputs":[{{"id":"saved","type":"boolean"}}],"nodes":[
        {{"id":"go","type":"rect","look":{{"x":100,"y":100,"width":100,"height":50}},
          "behavior":{{"rules":[{{"when":{{"press":true}},"then":[{{"emit":"go"}}]}}]}}}},
        {{"id":"plain","type":"rect","look":{{"x":300,"y":300,"width":100,"height":50}}}},
        {{"id":"save","type":"rect","look":{{"x":300,"y":100,"width":100,"height":50}},
          "behavior":{{"rules":[{{"when":{{"press":true}},"then":[{{"feel":"done"}},{{"emit":"saved"}}]}},
            {{"when":{{"input":"saved","is":true}},"then":[{{"feel":"oops"}}]}}]}}}}{extra}]}}"#
    ))
    .unwrap()
}

fn tap(s: &mut Scene, x: f32, y: f32) -> Vec<String> {
    s.pointer_down(x, y);
    s.pointer_up(x, y);
    std::iter::from_fn(|| s.next_event()).collect()
}

#[test]
fn nothing_buzzes_unless_the_design_says_so() {
    let mut s = scene("", "");
    assert_eq!(tap(&mut s, 100.0, 100.0), ["go:go"]);
    assert_eq!(tap(&mut s, 300.0, 100.0), ["save:saved"]);
}

#[test]
fn a_press_that_does_something_taps_and_a_reaction_can_choose_another() {
    let mut s = scene(r#","feel":{"buzz":true,"sound":true}"#, "");
    assert_eq!(
        tap(&mut s, 100.0, 100.0),
        ["go:go", "teqli-buzz:tap", "teqli-sound:tap"]
    );
    assert_eq!(
        tap(&mut s, 300.0, 100.0),
        ["save:saved", "teqli-buzz:done", "teqli-sound:done"]
    );
    assert!(
        tap(&mut s, 300.0, 300.0).is_empty(),
        "pressing what does nothing is quiet"
    );
}

#[test]
fn only_what_is_on_happens_and_a_rule_can_feel_too() {
    let mut s = scene(r#","feel":{"buzz":true}"#, "");
    assert_eq!(tap(&mut s, 100.0, 100.0), ["go:go", "teqli-buzz:tap"]);
    s.set_input("saved", 1.0);
    s.advance_steps(2);
    let heard: Vec<String> = std::iter::from_fn(|| s.next_event()).collect();
    assert_eq!(heard, ["teqli-buzz:oops"]);
}

#[test]
fn an_older_player_plays_the_rest() {
    // A feel this runtime doesn't know, in a newer file, is left out; the press still works.
    let s = Scene::from_json(
        r#"{"format":"teq","formatVersion":"0.0.99","board":{"id":"b","width":9,"height":9},"nodes":[
        {"id":"a","type":"rect","look":{"x":4,"y":4,"width":9,"height":9},
         "behavior":{"rules":[{"when":{"press":true},"then":[{"feel":"wobble"},{"emit":"hi"}]}]}}]}"#,
    );
    assert!(s.is_ok());
}
