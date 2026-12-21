//! Words that write themselves in: how much of them shows, from 0 to 1.

use teqli_core::{out, Scene, OUT_STRIDE};

#[test]
fn words_write_themselves_in_and_attached_layers_are_not_cut() {
    let mut s = Scene::from_json(
        r#"{"format":"teq","formatVersion":"0.0.7","board":{"id":"b","width":400,"height":400},
        "timelines":[{"id":"arrive","duration":1,"autoplay":true}],
        "nodes":[
          {"id":"hi","type":"text","look":{"x":100,"y":100,"width":200,"height":40,"text":"Hello there"},
            "tracks":[{"timeline":"arrive","property":"write","keys":[{"t":0,"v":0},{"t":1,"v":1}]}]},
          {"id":"dot","type":"rect","rig":{"parent":"hi"},"look":{"x":100,"y":140,"width":10,"height":10}}]}"#,
    )
    .unwrap();
    let at = |s: &Scene, id: &str| s.output()[s.node_index(id).unwrap() * OUT_STRIDE + out::WRITE];
    s.step(1.0 / 60.0);
    assert!(
        at(&s, "hi") < 0.05,
        "starts with nothing shown: {}",
        at(&s, "hi")
    );
    for _ in 0..30 {
        s.step(1.0 / 60.0);
    }
    let half = at(&s, "hi");
    assert!((0.4..0.62).contains(&half), "half way: {half}");
    assert_eq!(at(&s, "dot"), 1.0);
    for _ in 0..60 {
        s.step(1.0 / 60.0);
    }
    assert_eq!(at(&s, "hi"), 1.0);
}

#[test]
fn a_layer_with_no_writing_shows_all_its_words() {
    let mut s = Scene::from_json(
        r#"{"format":"teq","formatVersion":"0.0.7","board":{"id":"b","width":400,"height":400},
        "nodes":[{"id":"hi","type":"text","look":{"x":100,"y":100,"width":200,"height":40,"text":"Hi"}}]}"#,
    )
    .unwrap();
    s.step(1.0 / 60.0);
    assert_eq!(s.output()[out::WRITE], 1.0);
}
