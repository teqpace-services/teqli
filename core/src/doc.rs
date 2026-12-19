//! The `.teq` v0 document: the data a designer saves.
//!
//! v0 is the Phase 0 subset: one board, a flat list of nodes, inputs, and each
//! node's behavior block (personality, behaviors, rules). The full zip container
//! described in `docs/05-teq-format.md` arrives in 0.1; v0 is a single JSON file
//! (`*.teq.json`). The JSON Schema lives in `spec/teq-v0.schema.json`.

use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::motion::{StateLook, TimelineDef, Track};

/// The format version this core writes, and the newest it reads.
pub const FORMAT_VERSION: &str = "0.0.5";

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
        let doc: Document = serde_json::from_str(text).map_err(LoadError::Json)?;
        if doc.format != "teq" {
            return Err(LoadError::NotTeq(doc.format));
        }
        // Runtimes read any older minor version; a newer major or minor is refused.
        let parse = |v: &str| -> Option<(u32, u32)> {
            let mut it = v.split('.');
            Some((it.next()?.parse().ok()?, it.next()?.parse().ok()?))
        };
        match (parse(&doc.format_version), parse(FORMAT_VERSION)) {
            (Some(file), Some(ours)) if file <= ours => {}
            _ => return Err(LoadError::TooNew(doc.format_version)),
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
}
