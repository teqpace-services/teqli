//! The `.teq` v0 document: the data a designer saves.
//!
//! v0 is the Phase 0 subset: one board, a flat list of nodes, inputs, and each
//! node's behavior block (personality, behaviors, rules). The full zip container
//! described in `docs/05-teq-format.md` arrives in 0.1; v0 is a single JSON file
//! (`*.teq.json`). The JSON Schema lives in `spec/teq-v0.schema.json`.

use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::motion::{Property, StateLook, TimelineDef, Track};

/// The format version this core writes, and the newest it reads.
pub const FORMAT_VERSION: &str = "0.0.8";

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Document {
    pub format: String,
    pub format_version: String,
    #[serde(default)]
    pub name: String,
    pub board: Board,
    #[serde(default)]
    pub inputs: Vec<InputDef>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub timelines: Vec<TimelineDef>,
    #[serde(default)]
    pub nodes: Vec<Node>,
    /// Whether presses and `feel` reactions buzz and make small sounds. Both are off unless turned on.
    #[serde(default, skip_serializing_if = "Feel::is_off")]
    pub feel: Feel,
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct Feel {
    #[serde(default)]
    pub buzz: bool,
    #[serde(default)]
    pub sound: bool,
}

impl Feel {
    pub fn is_off(&self) -> bool {
        !self.buzz && !self.sound
    }
}

/// A small buzz and sound. Players make them in the way their system does.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum FeelKind {
    /// Pressing something.
    Tap,
    /// A switch, a check box or a step of a slider.
    Tick,
    /// Something went well.
    Done,
    /// Something went wrong.
    Oops,
    /// Something heavy landed.
    Firm,
}

impl FeelKind {
    pub fn name(self) -> &'static str {
        match self {
            FeelKind::Tap => "tap",
            FeelKind::Tick => "tick",
            FeelKind::Done => "done",
            FeelKind::Oops => "oops",
            FeelKind::Firm => "firm",
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Board {
    pub id: String,
    #[serde(rename = "type", default = "default_board_type")]
    pub kind: String,
    pub width: f32,
    pub height: f32,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub background: Option<String>,
    /// How much of a taller screen shows at once. The rest scrolls.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub scroll: Option<f32>,
}

fn default_board_type() -> String {
    "animated".into()
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct InputDef {
    pub id: String,
    #[serde(rename = "type")]
    pub kind: InputKind,
    #[serde(default)]
    pub default: Value,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum InputKind {
    Boolean,
    Number,
    Trigger,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Node {
    pub id: String,
    #[serde(rename = "type")]
    pub kind: String,
    #[serde(default)]
    pub name: String,
    pub look: Look,
    /// Attached to another node: moves, turns and squashes with it.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub rig: Option<Rig>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub behavior: Option<BehaviorBlock>,
    /// Looks for the states that rules put this node in, by state name.
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    pub states: BTreeMap<String, StateLook>,
    /// Keyframes, one track per timeline and property.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub tracks: Vec<Track>,
    /// Picked up and moved with a finger or the mouse.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub drag: Option<Drag>,
    /// Properties that follow an input.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub bind: Vec<Bind>,
    /// While it shows, a press on it doesn't reach the nodes behind it.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub stops: bool,
    /// Its parts can be moved inside it with a finger or a wheel, along this axis.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub scroll: Option<Axis>,
    /// Stays where it is when the screen scrolls, like a header or tabs.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub fixed: bool,
    /// The editor's: an element of its library, and the element this was drawn for. Kept, and otherwise ignored.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub element: Option<serde_json::Value>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub part: Option<serde_json::Value>,
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Axis {
    X,
    Y,
    #[default]
    Both,
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct Rect {
    pub x: f32,
    pub y: f32,
    pub width: f32,
    pub height: f32,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Drag {
    pub axis: Axis,
    /// The node's box stays inside this, in board pixels.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub within: Option<Rect>,
    /// A number input that says how far along it is, 0 to 1.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub input: Option<String>,
    /// How many even stops it can rest on, 2 or more.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub steps: Option<u32>,
    /// Springs home when let go.
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub back: bool,
}

/// An input from `from[0]` to `from[1]` takes the property from `to[0]` to `to[1]`.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Bind {
    pub input: String,
    #[serde(deserialize_with = "not_a_colour")]
    pub property: Property,
    pub from: [f32; 2],
    pub to: [f32; 2],
    /// About how many seconds it takes to get there. 0.3 if left out, 0 is at once.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub time: Option<f32>,
}

fn not_a_colour<'de, D: serde::Deserializer<'de>>(d: D) -> Result<Property, D::Error> {
    match Property::deserialize(d)? {
        Property::Fill | Property::Stroke | Property::TextColor => {
            Err(serde::de::Error::custom("bind can't change a colour"))
        }
        p => Ok(p),
    }
}

/// How a part is joined to its parent. `look` and `blink` make eyes: the part
/// shifts toward whatever the parent is looking at, and closes when it blinks.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Rig {
    pub parent: String,
    /// Pixels the part shifts when the parent looks all the way to one side.
    #[serde(default)]
    pub look: f32,
    #[serde(default)]
    pub blink: bool,
    /// How loosely the part swings from its hinge when its parent moves:
    /// 0 is rigid, 1 is floppy.
    #[serde(default)]
    pub sway: f32,
    /// Where it's joined, from -1 to 1 across its own box: `[0, 1]` is the
    /// middle of its bottom edge. Left out, it's the point nearest the parent.
    #[serde(default)]
    pub hinge: Option<[f32; 2]>,
}

/// How a node looks. Positions are the node's centre, in board pixels, y down.
/// Only what the core needs is here. Paths, gradients, images, fonts and icons
/// are for whoever draws: see `spec/teq-v0.schema.json`.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Look {
    pub x: f32,
    pub y: f32,
    pub width: f32,
    pub height: f32,
    /// Degrees, clockwise.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub rotation: Option<f32>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub opacity: Option<f32>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub fill: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub stroke: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub stroke_width: Option<f32>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub corner_radius: Option<f32>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub text: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub text_color: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub font_size: Option<f32>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub font_weight: Option<f32>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BehaviorBlock {
    #[serde(default)]
    pub personality: PersonalityDef,
    #[serde(default)]
    pub behaviors: Vec<Behavior>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub bounds: Option<Bounds>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub moods: Option<Moods>,
    #[serde(default)]
    pub rules: Vec<Rule>,
}

/// How strongly each mood can take hold, 0 (never) to 1. Attention and presses excite,
/// being left alone bores, and a lot of excitement tires. Moods nudge the personality
/// while they last, so the node seems to remember.
#[derive(Debug, Clone, Copy, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Moods {
    #[serde(default)]
    pub excited: f32,
    #[serde(default)]
    pub bored: f32,
    #[serde(default)]
    pub tired: f32,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum MoodName {
    Excited,
    Bored,
    Tired,
}

/// A preset name, plus any sliders that override it. All sliders are 0–1.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PersonalityDef {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub preset: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub energy: Option<f32>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub curiosity: Option<f32>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub shyness: Option<f32>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub playfulness: Option<f32>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub calm: Option<f32>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(untagged)]
pub enum Bounds {
    /// `"board"`: stay inside the board.
    Named(String),
    /// A rectangle in board pixels (top-left corner, size).
    Rect {
        x: f32,
        y: f32,
        width: f32,
        height: f32,
    },
}

/// A behavior: a reusable rule that drives the node. `id` defaults to the type
/// name, so rules can say `{"disable": "avoid"}`.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Behavior {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub id: Option<String>,
    #[serde(default = "yes")]
    pub enabled: bool,
    #[serde(flatten)]
    pub kind: BehaviorKind,
}

fn yes() -> bool {
    true
}

impl Behavior {
    pub fn id(&self) -> &str {
        self.id.as_deref().unwrap_or(self.kind.name())
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "type", rename_all = "camelCase")]
pub enum BehaviorKind {
    /// Breathing, drifting and blinking from smooth noise; wanders when bored.
    Idle {
        #[serde(default, skip_serializing_if = "Option::is_none")]
        wander: Option<f32>,
        #[serde(default = "yes")]
        blink: bool,
    },
    /// Notices the pointer within a radius: looks at it and leans toward or
    /// away from it, depending on shyness. Loses interest if the pointer sits still.
    Attention {
        #[serde(default, skip_serializing_if = "Option::is_none")]
        radius: Option<f32>,
    },
    /// Moves toward the pointer, keeping a gap.
    Follow {
        #[serde(default, skip_serializing_if = "Option::is_none")]
        gap: Option<f32>,
    },
    /// Keeps a distance from the pointer and stays inside its bounds.
    Avoid {
        #[serde(default, skip_serializing_if = "Option::is_none")]
        radius: Option<f32>,
    },
    /// Slowly swells and settles while at rest; fades out while moving.
    Breathe {
        #[serde(default, skip_serializing_if = "Option::is_none")]
        amount: Option<f32>,
    },
    /// Squash and stretch from speed and from hitting the bounds.
    Squash {
        #[serde(default, skip_serializing_if = "Option::is_none")]
        amount: Option<f32>,
    },
}

impl BehaviorKind {
    pub fn name(&self) -> &'static str {
        match self {
            BehaviorKind::Idle { .. } => "idle",
            BehaviorKind::Attention { .. } => "attention",
            BehaviorKind::Follow { .. } => "follow",
            BehaviorKind::Avoid { .. } => "avoid",
            BehaviorKind::Breathe { .. } => "breathe",
            BehaviorKind::Squash { .. } => "squash",
        }
    }
}

/// "When ___ then ___". A `when` on an input or state holds for as long as it
/// is true (its actions apply while it holds); a `when` on `press` fires once
/// per press on the node.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Rule {
    pub when: Condition,
    #[serde(default, rename = "if", skip_serializing_if = "Vec::is_empty")]
    pub only_if: Vec<Condition>,
    pub then: Vec<Action>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(untagged)]
pub enum Condition {
    Input {
        input: String,
        is: Value,
    },
    State {
        state: String,
    },
    Press {
        press: bool,
    },
    /// The node has been in a mood for a while.
    Mood {
        mood: MoodName,
    },
    /// The pointer is over the node.
    Hover {
        hover: bool,
    },
    /// A finger or the mouse was swept across the node, this way.
    Swipe {
        swipe: Way,
    },
}

/// Which way a swipe went.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Way {
    Left,
    Right,
    Up,
    Down,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(untagged)]
pub enum Action {
    Enable {
        enable: String,
    },
    Disable {
        disable: String,
    },
    State {
        state: String,
    },
    Emit {
        emit: String,
    },
    Impulse {
        impulse: [f32; 2],
    },
    /// A quick squash that springs back. 1 is a firm press; negative stretches.
    Pop {
        pop: f32,
    },
    /// Play a timeline from its start.
    Play {
        play: String,
    },
    /// Stop a timeline and drop what it was doing.
    Stop {
        stop: String,
    },
    /// Set an input from inside the design. With `after`, that many seconds later;
    /// doing it again before then starts the wait again.
    Set {
        set: String,
        to: To,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        after: Option<f32>,
    },
    /// A buzz and a small sound, when the design has them on.
    Feel {
        feel: FeelKind,
    },
    /// Add to a number input.
    Add {
        set: String,
        by: f64,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        after: Option<f32>,
    },
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(untagged)]
pub enum To {
    Bool(bool),
    Number(f64),
    Flip(Flip),
    /// What another input holds when it is set.
    Input {
        input: String,
    },
}

/// On if it was off, off if it was on.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Flip {
    Flip,
}

#[derive(Debug)]
pub enum LoadError {
    Json(serde_json::Error),
    NotTeq(String),
    TooNew(String),
    Invalid(String),
}

impl std::fmt::Display for LoadError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            LoadError::Json(e) => write!(f, "not valid .teq JSON: {e}"),
            LoadError::NotTeq(s) => write!(f, "\"format\" is \"{s}\", expected \"teq\""),
            LoadError::TooNew(v) => write!(
                f,
                "file is format {v}, this runtime reads up to {FORMAT_VERSION}"
            ),
            LoadError::Invalid(s) => write!(f, "{s}"),
        }
    }
}

impl std::error::Error for LoadError {}

impl Document {
    pub fn from_json(text: &str) -> Result<Self, LoadError> {
        let doc = match serde_json::from_str::<Document>(text) {
            Ok(doc) => doc,
            // A newer file may use a trigger or behavior this runtime hasn't heard of. Play the rest.
            Err(e) => Document::without_news(text).ok_or(LoadError::Json(e))?,
        };
        if doc.format != "teq" {
            return Err(LoadError::NotTeq(doc.format));
        }
        if !can_read(&doc.format_version, FORMAT_VERSION) {
            return Err(LoadError::TooNew(doc.format_version));
        }
        let mut seen = std::collections::HashSet::new();
        for n in &doc.nodes {
            if !seen.insert(n.id.as_str()) {
                return Err(LoadError::Invalid(format!(
                    "duplicate node id \"{}\"",
                    n.id
                )));
            }
        }
        for n in &doc.nodes {
            // Follow the parents up; a chain longer than the node list is a loop.
            let mut at = n;
            for _ in 0..=doc.nodes.len() {
                let Some(rig) = &at.rig else { break };
                at = doc
                    .nodes
                    .iter()
                    .find(|p| p.id == rig.parent)
                    .ok_or_else(|| {
                        LoadError::Invalid(format!(
                            "node \"{}\" is attached to \"{}\", which doesn't exist",
                            at.id, rig.parent
                        ))
                    })?;
            }
            if at.rig.is_some() {
                return Err(LoadError::Invalid(format!(
                    "node \"{}\" is attached to itself through its parents",
                    n.id
                )));
            }
        }
        Ok(doc)
    }

    /// Whether the file was written for this version or a newer one: for the few rules
    /// that older files have to do without, to behave as they always did.
    pub(crate) fn since(&self, version: [u32; 3]) -> bool {
        parts(&self.format_version).is_some_and(|v| v >= version)
    }

    /// A file newer than this runtime, with only the parts of it that are understood.
    /// `None` if it isn't newer: then what isn't understood is a mistake, and gets reported.
    fn without_news(text: &str) -> Option<Document> {
        let mut v: Value = serde_json::from_str(text).ok()?;
        let version = v.get("formatVersion")?.as_str()?;
        let newer = parts(version)? > parts(FORMAT_VERSION)?;
        if !newer || !can_read(version, FORMAT_VERSION) {
            return None;
        }
        fn known<T: serde::de::DeserializeOwned>(list: Option<&mut Value>) {
            if let Some(Value::Array(a)) = list {
                a.retain(|x| serde_json::from_value::<T>(x.clone()).is_ok());
            }
        }
        for n in v.get_mut("nodes")?.as_array_mut()? {
            known::<Track>(n.get_mut("tracks"));
            known::<Bind>(n.get_mut("bind"));
            if let Some(d) = n.get_mut("drag") {
                if serde_json::from_value::<Drag>(d.clone()).is_err() {
                    *d = Value::Null;
                }
            }
            if let Some(b) = n.get_mut("behavior") {
                known::<Behavior>(b.get_mut("behaviors"));
                if let Some(Value::Array(rules)) = b.get_mut("rules") {
                    for r in rules.iter_mut() {
                        known::<Action>(r.get_mut("then"));
                    }
                }
                // A rule with a condition that isn't understood must not run at all.
                known::<Rule>(b.get_mut("rules"));
            }
        }
        known::<InputDef>(v.get_mut("inputs"));
        serde_json::from_value(v).ok()
    }
}

fn parts(v: &str) -> Option<[u32; 3]> {
    let mut it = v.split('.').map(|p| p.parse().ok());
    Some([it.next()??, it.next()??, it.next().flatten().unwrap_or(0)])
}

/// Anything older. From 1.0 on, also anything newer with the same first number; before
/// that, the same first two.
fn can_read(file: &str, ours: &str) -> bool {
    match (parts(file), parts(ours)) {
        (Some(f), Some(o)) => f <= o || (f[0] == o[0] && (f[0] > 0 || f[1] == o[1])),
        _ => false,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn which_versions_can_be_read() {
        for (file, ours, yes) in [
            ("0.0.1", "0.0.5", true),
            ("0.0.9", "0.0.5", true),
            ("0.1.0", "0.0.5", false),
            ("0.9.0", "1.0.0", true),
            ("1.7.2", "1.0.0", true),
            ("2.0.0", "1.9.0", false),
            ("1", "1.0.0", false),
            ("x.y.z", "1.0.0", false),
        ] {
            assert_eq!(can_read(file, ours), yes, "{file} with {ours}");
        }
    }

    #[test]
    fn news_in_a_newer_file_is_left_out() {
        let json = |v: &str| {
            format!(
                r##"{{"format":"teq","formatVersion":"{v}","board":{{"id":"b","width":9,"height":9}},
            "nodes":[{{"id":"a","type":"blob3","look":{{"x":1,"y":1,"width":1,"height":1}},"hologram":true,
              "behavior":{{"behaviors":[{{"type":"idle"}},{{"type":"juggle"}}],"rules":[
                {{"when":{{"smell":"rain"}},"then":[{{"pop":1}}]}},
                {{"when":{{"press":true}},"then":[{{"sing":"la"}},{{"pop":1}}]}},
                {{"when":{{"press":true}},"if":[{{"smell":"rain"}}],"then":[{{"pop":1}}]}}]}}}}]}}"##
            )
        };
        let doc = Document::from_json(&json("0.0.99")).unwrap();
        let b = doc.nodes[0].behavior.as_ref().unwrap();
        assert_eq!((b.behaviors.len(), b.rules.len()), (1, 1));
        assert_eq!(b.rules[0].then.len(), 1);
        // In a file of our own age it's a mistake, and says so.
        assert!(matches!(
            Document::from_json(&json(FORMAT_VERSION)),
            Err(LoadError::Json(_))
        ));
        assert!(matches!(
            Document::from_json(&json("0.1.0")),
            Err(LoadError::Json(_) | LoadError::TooNew(_))
        ));
    }

    #[test]
    fn news_in_drags_and_binds_is_left_out_too() {
        let json = |v: &str| {
            format!(
                r##"{{"format":"teq","formatVersion":"{v}","board":{{"id":"b","width":9,"height":9}},
            "nodes":[{{"id":"a","type":"rect","look":{{"x":1,"y":1,"width":1,"height":1}},"drag":{{"axis":"spiral"}},
              "bind":[{{"input":"p","property":"x","from":[0,1],"to":[0,9]}},{{"input":"p","property":"fill","from":[0,1],"to":[0,9]}}],
              "behavior":{{"rules":[{{"when":{{"press":true}},"then":[{{"set":"p","to":"later"}},{{"set":"p","to":"flip"}},{{"set":"p","by":1}}]}}]}}}}]}}"##
            )
        };
        let doc = Document::from_json(&json("0.0.99")).unwrap();
        let n = &doc.nodes[0];
        assert!(n.drag.is_none() && n.bind.len() == 1);
        assert_eq!(n.behavior.as_ref().unwrap().rules[0].then.len(), 2);
        assert!(Document::from_json(&json(FORMAT_VERSION)).is_err());
    }

    /// The editor's own marks on a node come back out as they went in, whatever they hold.
    #[test]
    fn the_editors_marks_are_kept() {
        let json = r##"{"format":"teq","formatVersion":"0.0.6","style":{"any":1},"board":{"id":"b","width":9,"height":9},"nodes":[
            {"id":"e","type":"frame","look":{"x":0,"y":0,"width":1,"height":1},"element":{"kind":"tick","look":"soft","props":{"on":true,"size":2,"label":"Yes"}}},
            {"id":"e.box","type":"rect","look":{"x":0,"y":0,"width":1,"height":1},"part":"e"}]}"##;
        let out = serde_json::to_value(Document::from_json(json).unwrap()).unwrap();
        let was: serde_json::Value = serde_json::from_str(json).unwrap();
        assert_eq!(out["nodes"][0]["element"], was["nodes"][0]["element"]);
        assert_eq!(out["nodes"][1]["part"], "e");
    }

    /// Files saved by earlier versions, kept as they were. None of these may ever stop opening.
    #[test]
    fn old_files_still_open() {
        let dir = concat!(env!("CARGO_MANIFEST_DIR"), "/../spec/compat");
        let mut seen = 0;
        for f in std::fs::read_dir(dir).unwrap() {
            let path = f.unwrap().path();
            if path.extension().is_some_and(|e| e == "json") {
                let text = std::fs::read_to_string(&path).unwrap();
                let mut s = crate::Scene::from_json(&text)
                    .unwrap_or_else(|e| panic!("{}: {e}", path.display()));
                s.advance_steps(240);
                assert!(s.node_count() > 0);
                seen += 1;
            }
        }
        assert!(seen >= 4);
    }
}
