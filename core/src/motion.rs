//! Poses: how a node looks away from its design. State looks and timelines
//! both produce one. Positions and turns are added to wherever the physics has
//! put the node, scale and opacity multiply, and a colour replaces the old one,
//! so keyframes, states and personality can all act on a node at once.

use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::doc::{LoadError, Look};

pub type Rgba = [f32; 4];

/// `#RRGGBB` or `#RRGGBBAA` as 0–1 floats.
pub fn parse_color(s: &str) -> Option<Rgba> {
    let hex = s.strip_prefix('#')?;
    if !hex.is_ascii() || !(hex.len() == 6 || hex.len() == 8) {
        return None;
    }
    let mut c = [0.0, 0.0, 0.0, 1.0];
    for (i, v) in c.iter_mut().enumerate().take(hex.len() / 2) {
        *v = u8::from_str_radix(&hex[i * 2..i * 2 + 2], 16).ok()? as f32 / 255.0;
    }
    Some(c)
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub enum NamedEase {
    Linear,
    In,
    Out,
    #[default]
    InOut,
    /// Overshoots a little, then settles.
    Back,
    /// Stays put, then jumps at the next key.
    Hold,
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(untagged)]
pub enum Ease {
    Named(NamedEase),
    /// A cubic bezier, like CSS `cubic-bezier(x1, y1, x2, y2)`.
    Bezier([f32; 4]),
}

impl Default for Ease {
    fn default() -> Self {
        Ease::Named(NamedEase::InOut)
    }
}

impl Ease {
    pub fn at(self, t: f32) -> f32 {
        let t = t.clamp(0.0, 1.0);
        let b = match self {
            Ease::Named(NamedEase::Linear) => return t,
            Ease::Named(NamedEase::Hold) => return if t < 1.0 { 0.0 } else { 1.0 },
            Ease::Named(NamedEase::In) => [0.42, 0.0, 1.0, 1.0],
            Ease::Named(NamedEase::Out) => [0.0, 0.0, 0.58, 1.0],
            Ease::Named(NamedEase::InOut) => [0.42, 0.0, 0.58, 1.0],
            Ease::Named(NamedEase::Back) => [0.34, 1.56, 0.64, 1.0],
            Ease::Bezier(b) => b,
        };
        if t == 0.0 || t == 1.0 {
            return t;
        }
        let axis = |p1: f32, p2: f32, s: f32| {
            let r = 1.0 - s;
            3.0 * r * r * s * p1 + 3.0 * r * s * s * p2 + s * s * s
        };
        let (x1, x2) = (b[0].clamp(0.0, 1.0), b[2].clamp(0.0, 1.0));
        // x(s) only ever grows, so halving the gap always finds it.
        let (mut lo, mut hi) = (0.0f32, 1.0f32);
        for _ in 0..20 {
            let mid = (lo + hi) * 0.5;
            if axis(x1, x2, mid) < t {
                lo = mid;
            } else {
                hi = mid;
            }
        }
        axis(b[1], b[3], (lo + hi) * 0.5)
    }
}

/// What a node looks like in one of its states. Anything left out stays as designed.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct StateLook {
    /// Pixels moved from the design.
    pub x: f32,
    pub y: f32,
    /// Degrees turned from the design.
    pub rotation: f32,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub scale: Option<f32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub opacity: Option<f32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub fill: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub stroke: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub text_color: Option<String>,
    /// Seconds to get there. 0.25 if left out.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub duration: Option<f32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub ease: Option<Ease>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TimelineDef {
    pub id: String,
    /// Seconds.
    pub duration: f32,
    #[serde(default, rename = "loop")]
    pub looped: bool,
    /// Start when the document starts. Otherwise a rule or the app plays it.
    #[serde(default)]
    pub autoplay: bool,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Property {
    X,
    Y,
    Rotation,
    Scale,
    ScaleX,
    ScaleY,
    Opacity,
    Fill,
    Stroke,
    TextColor,
    /// How much of the words show, from 0 to 1. The rest is there but clear, so lines never move.
    Write,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Track {
    pub timeline: String,
    pub property: Property,
    pub keys: Vec<Key>,
}

/// A value at a time. `ease` shapes the way from this key to the next.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Key {
    pub t: f32,
    pub v: Value,
    #[serde(default)]
    pub ease: Ease,
}

/// Offsets from the design, plus the three colours.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Pose {
    pub x: f32,
    pub y: f32,
    /// Radians.
    pub rotation: f32,
    pub scale_x: f32,
    pub scale_y: f32,
    pub opacity: f32,
    /// How much of the words show, 0 to 1.
    pub write: f32,
    pub fill: Rgba,
    pub stroke: Rgba,
    pub text: Rgba,
}

const CLEAR: Rgba = [0.0; 4];
pub const DEFAULT_TEXT: &str = "#1d1b29";

impl Pose {
    pub fn design(look: &Look) -> Pose {
        let color = |c: &Option<String>| c.as_deref().and_then(parse_color).unwrap_or(CLEAR);
        Pose {
            x: 0.0,
            y: 0.0,
            rotation: 0.0,
            scale_x: 1.0,
            scale_y: 1.0,
            opacity: look.opacity.unwrap_or(1.0).clamp(0.0, 1.0),
            write: 1.0,
            fill: color(&look.fill),
            stroke: color(&look.stroke),
            text: look
                .text_color
                .as_deref()
                .and_then(parse_color)
                .or_else(|| parse_color(DEFAULT_TEXT))
                .unwrap_or(CLEAR),
        }
    }

    /// The design with a state's look on top.
    pub fn for_state(design: &Pose, s: &StateLook) -> Pose {
        let color = |c: &Option<String>, or: Rgba| c.as_deref().and_then(parse_color).unwrap_or(or);
        let k = s.scale.unwrap_or(1.0);
        Pose {
            x: s.x,
            y: s.y,
            rotation: s.rotation.to_radians(),
            scale_x: k,
            scale_y: k,
            opacity: s.opacity.unwrap_or(design.opacity).clamp(0.0, 1.0),
            write: design.write,
            fill: color(&s.fill, design.fill),
            stroke: color(&s.stroke, design.stroke),
            text: color(&s.text_color, design.text),
        }
    }

    pub fn mix(a: &Pose, b: &Pose, k: f32) -> Pose {
        let n = |a: f32, b: f32| a + (b - a) * k;
        Pose {
            x: n(a.x, b.x),
            y: n(a.y, b.y),
            rotation: n(a.rotation, b.rotation),
            scale_x: n(a.scale_x, b.scale_x),
            scale_y: n(a.scale_y, b.scale_y),
            opacity: n(a.opacity, b.opacity).clamp(0.0, 1.0),
            write: n(a.write, b.write).clamp(0.0, 1.0),
            fill: mix_color(a.fill, b.fill, k),
            stroke: mix_color(a.stroke, b.stroke, k),
            text: mix_color(a.text, b.text, k),
        }
    }

    pub fn apply(&mut self, p: Property, v: &Sample) {
        match (p, v) {
            (Property::X, Sample::Number(v)) => self.x += v,
            (Property::Y, Sample::Number(v)) => self.y += v,
            (Property::Rotation, Sample::Number(v)) => self.rotation += v.to_radians(),
            (Property::Scale, Sample::Number(v)) => {
                self.scale_x *= v;
                self.scale_y *= v;
            }
            (Property::ScaleX, Sample::Number(v)) => self.scale_x *= v,
            (Property::ScaleY, Sample::Number(v)) => self.scale_y *= v,
            (Property::Opacity, Sample::Number(v)) => {
                self.opacity = (self.opacity * v).clamp(0.0, 1.0)
            }
            (Property::Write, Sample::Number(v)) => self.write = (self.write * v).clamp(0.0, 1.0),
            (Property::Fill, Sample::Color(c)) => self.fill = *c,
            (Property::Stroke, Sample::Color(c)) => self.stroke = *c,
            (Property::TextColor, Sample::Color(c)) => self.text = *c,
            _ => {}
        }
    }
}

fn mix_color(a: Rgba, b: Rgba, k: f32) -> Rgba {
    // Fading from nothing: take the other colour's hue, don't pass through black.
    let a = if a[3] == 0.0 {
        [b[0], b[1], b[2], 0.0]
    } else {
        a
    };
    let b = if b[3] == 0.0 {
        [a[0], a[1], a[2], 0.0]
    } else {
        b
    };
    std::array::from_fn(|i| (a[i] + (b[i] - a[i]) * k).clamp(0.0, 1.0))
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub enum Sample {
    Number(f32),
    Color(Rgba),
}

/// A track checked and ready to read.
#[derive(Debug, Clone)]
pub struct Curve {
    pub timeline: usize,
    pub property: Property,
    keys: Vec<(f32, Sample, Ease)>,
}

impl Curve {
    pub fn new(track: &Track, timelines: &[TimelineDef], node: &str) -> Result<Curve, LoadError> {
        let bad = |m: String| LoadError::Invalid(format!("node \"{node}\": {m}"));
        let timeline = timelines
            .iter()
            .position(|t| t.id == track.timeline)
            .ok_or_else(|| bad(format!("there is no timeline \"{}\"", track.timeline)))?;
        if track.keys.is_empty() {
            return Err(bad("a track has no keys".into()));
        }
        let color = matches!(
            track.property,
            Property::Fill | Property::Stroke | Property::TextColor
        );
        let mut keys = Vec::with_capacity(track.keys.len());
        for k in &track.keys {
            let v = match &k.v {
                Value::Number(n) if !color => n.as_f64().map(|n| Sample::Number(n as f32)),
                Value::String(s) if color => parse_color(s).map(Sample::Color),
                _ => None,
            };
            let v = v.ok_or_else(|| {
                bad(format!(
                    "{} isn't a {}",
                    k.v,
                    if color { "colour" } else { "number" }
                ))
            })?;
            keys.push((k.t, v, k.ease));
        }
        keys.sort_by(|a, b| a.0.total_cmp(&b.0));
        Ok(Curve {
            timeline,
            property: track.property,
            keys,
        })
    }

    pub fn at(&self, t: f32) -> Sample {
        let after = self.keys.partition_point(|k| k.0 <= t);
        if after == 0 {
            return self.keys[0].1;
        }
        if after == self.keys.len() {
            return self.keys[after - 1].1;
        }
        let (a, b) = (&self.keys[after - 1], &self.keys[after]);
        let k = a.2.at((t - a.0) / (b.0 - a.0));
        match (a.1, b.1) {
            (Sample::Number(x), Sample::Number(y)) => Sample::Number(x + (y - x) * k),
            (Sample::Color(x), Sample::Color(y)) => Sample::Color(mix_color(x, y, k)),
            (x, _) => x,
        }
    }
}

/// Where a timeline is. `None` until it first plays, and again after `stop`.
#[derive(Debug, Clone, Copy, Default, PartialEq)]
pub struct Playhead {
    pub at: Option<f32>,
    pub playing: bool,
}

impl Playhead {
    pub fn advance(&mut self, def: &TimelineDef, dt: f32, reduce_motion: bool) {
        let Some(t) = self.at.filter(|_| self.playing) else {
            return;
        };
        if reduce_motion {
            // Skip to the end. A loop has no end, so it rests as designed.
            *self = Playhead {
                at: (!def.looped).then_some(def.duration),
                playing: false,
            };
            return;
        }
        let mut t = t + dt;
        if t >= def.duration {
            if def.looped && def.duration > 0.0 {
                t %= def.duration;
            } else {
                t = def.duration;
                self.playing = false;
            }
        }
        self.at = Some(t);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn colors_parse() {
        assert_eq!(parse_color("#ff000080").unwrap()[0], 1.0);
        assert!((parse_color("#ff000080").unwrap()[3] - 0.502).abs() < 0.01);
        for bad in ["red", "#12", "#gggggg", "#éééaa", ""] {
            assert!(parse_color(bad).is_none(), "{bad}");
        }
    }

    #[test]
    fn eases_start_and_end_in_place() {
        use NamedEase::*;
        for e in [Linear, In, Out, InOut, Back, Hold].map(Ease::Named) {
            assert_eq!((e.at(0.0), e.at(1.0)), (0.0, 1.0));
        }
        assert!((Ease::default().at(0.5) - 0.5).abs() < 1e-3);
        assert!(Ease::Named(In).at(0.3) < 0.3 && Ease::Named(Out).at(0.3) > 0.3);
        assert!(Ease::Named(Back).at(0.7) > 1.0);
        assert_eq!(Ease::Named(Hold).at(0.99), 0.0);
    }
}
