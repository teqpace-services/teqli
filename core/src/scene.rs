//! The live simulation: a loaded document, stepped at a fixed rate.
//!
//! States and behaviors change *targets*; springs handle the in-between.
//! Every step is exactly `DT` long and all randomness is seeded from node ids,
//! so the same file + the same inputs + the same steps give the same frames.

use std::collections::{HashMap, VecDeque};

use crate::doc::{
    Action, Axis, Behavior, BehaviorKind, Bind, Bounds, Condition, Document, Drag, Feel, FeelKind,
    Flip, InputKind, LoadError, Moods, Rect, Rule, To, Way,
};
use crate::mood::Mood;
use crate::motion::{Curve, Playhead, Pose, Sample, StateLook};
use crate::noise::{noise1, seed_from, Rng};
use crate::personality::{Personality, Tuning};

/// Simulation step: 120 per second.
pub const DT: f32 = 1.0 / 120.0;
/// At most this many steps per `step()` call (0.1 s); a longer stall is dropped
/// instead of fast-forwarded.
const MAX_STEPS_PER_CALL: u32 = 12;
/// A press that moves further than this, in board pixels, is a drag and not a tap.
const TAP_SLOP: f32 = 6.0;
/// Fainter than this counts as not there.
const UNSEEN: f32 = 0.02;

/// Floats per node in [`Scene::output`].
pub const OUT_STRIDE: usize = 24;
/// Index of each value inside a node's output.
pub mod out {
    pub const X: usize = 0;
    pub const Y: usize = 1;
    pub const SCALE_X: usize = 2;
    pub const SCALE_Y: usize = 3;
    pub const ROTATION: usize = 4;
    pub const LOOK_X: usize = 5;
    pub const LOOK_Y: usize = 6;
    pub const BLINK: usize = 7;
    pub const INTEREST: usize = 8;
    pub const AWAKE: usize = 9;
    /// Includes the opacity of everything it's attached to.
    pub const OPACITY: usize = 10;
    /// Colours: red, green, blue, alpha, each 0-1. Alpha 0 means don't draw it.
    pub const FILL: usize = 11;
    pub const STROKE: usize = 15;
    pub const TEXT: usize = 19;
    /// How much of the words show, 0 to 1. Not passed on to attached layers.
    pub const WRITE: usize = 23;
}

/// The built-in input every scene has.
pub const REDUCE_MOTION: &str = "reduceMotion";
/// How far the screen has scrolled, in pixels, when it is taller than it shows.
pub const SCREEN_SCROLL: &str = "screen.scroll";
/// Events a player turns into a buzz and a small sound. What follows the colon is a [`FeelKind`] name.
pub const BUZZ: &str = "teqli-buzz";
pub const SOUND: &str = "teqli-sound";
/// How fast a flick slows down, each second.
const FLICK_SLOWS: f32 = 2.6;

#[derive(Debug, Clone, Copy, Default, PartialEq)]
pub struct Vec2 {
    pub x: f32,
    pub y: f32,
}

impl Vec2 {
    pub const ZERO: Vec2 = Vec2 { x: 0.0, y: 0.0 };
    pub const fn new(x: f32, y: f32) -> Self {
        Vec2 { x, y }
    }
    pub fn len(self) -> f32 {
        libm::sqrtf(self.x * self.x + self.y * self.y)
    }
    pub fn dist(self, o: Vec2) -> f32 {
        (self - o).len()
    }
    pub fn norm_or(self, fallback: Vec2) -> Vec2 {
        let l = self.len();
        if l > 1e-4 {
            self * (1.0 / l)
        } else {
            fallback
        }
    }
    pub fn lerp(self, o: Vec2, t: f32) -> Vec2 {
        self + (o - self) * t
    }
}

impl std::ops::Add for Vec2 {
    type Output = Vec2;
    fn add(self, o: Vec2) -> Vec2 {
        Vec2::new(self.x + o.x, self.y + o.y)
    }
}
impl std::ops::Sub for Vec2 {
    type Output = Vec2;
    fn sub(self, o: Vec2) -> Vec2 {
        Vec2::new(self.x - o.x, self.y - o.y)
    }
}
impl std::ops::Mul<f32> for Vec2 {
    type Output = Vec2;
    fn mul(self, s: f32) -> Vec2 {
        Vec2::new(self.x * s, self.y * s)
    }
}
impl std::ops::AddAssign for Vec2 {
    fn add_assign(&mut self, o: Vec2) {
        self.x += o.x;
        self.y += o.y;
    }
}

/// Where a node's centre may go.
#[derive(Debug, Clone, Copy)]
struct Area {
    min: Vec2,
    max: Vec2,
}

impl Area {
    fn clamp(&self, p: Vec2) -> Vec2 {
        Vec2::new(
            p.x.clamp(self.min.x, self.max.x),
            p.y.clamp(self.min.y, self.max.y),
        )
    }
    fn center(&self) -> Vec2 {
        (self.min + self.max) * 0.5
    }
    /// Where the centre of a box may go for the box to stay inside `r`. A box too big for it stays in the middle.
    fn inside(r: Rect, half: Vec2) -> Area {
        let (w, h) = (r.width * 0.5, r.height * 0.5);
        let (cx, cy) = (r.x + w, r.y + h);
        let (ix, iy) = ((w - half.x).max(0.0), (h - half.y).max(0.0));
        Area {
            min: Vec2::new(cx - ix, cy - iy),
            max: Vec2::new(cx + ix, cy + iy),
        }
    }
}

#[derive(Debug, Clone)]
struct Slot {
    id: String,
    kind: BehaviorKind,
    base_enabled: bool,
    enabled: bool,
}

/// What rules send out of a node: events for the app, timelines to play or stop, inputs to set.
#[derive(Debug, Default)]
struct Outbox {
    events: VecDeque<String>,
    /// The one buzz this moment gives: the first a reaction asked for.
    feel: Option<FeelKind>,
    timelines: Vec<(String, bool)>,
    sets: Vec<Set>,
}

/// An input about to be set by a rule.
#[derive(Debug)]
struct Set {
    node: String,
    /// Which rule of the node, and which of its actions.
    rule: (usize, usize),
    input: String,
    change: Change,
    /// Steps still to wait.
    left: u32,
}

#[derive(Debug, Clone)]
enum Change {
    To(f64),
    By(f64),
    Flip,
    /// To what this input holds then.
    Copy(String),
}

impl Outbox {
    fn set(
        &mut self,
        node: &str,
        rule: (usize, usize),
        input: &str,
        change: Change,
        after: Option<f32>,
    ) {
        let left = libm::roundf(after.unwrap_or(0.0).max(0.0) / DT) as u32;
        if left > 0 {
            // The same rule again: the wait starts over.
            self.sets
                .retain(|s| s.left == 0 || s.rule != rule || s.node != node);
        }
        self.sets.push(Set {
            node: node.into(),
            rule,
            input: input.into(),
            change,
            left,
        });
    }
}

/// A node's `drag`, ready to use.
#[derive(Debug, Clone)]
struct Grip {
    axis: Axis,
    within: Option<Area>,
    input: Option<String>,
    /// The number of gaps between its stops.
    gaps: Option<f32>,
    back: bool,
    /// The input's value the node last went to, or wrote itself.
    seen: f64,
}

impl Grip {
    /// `or` is where it can go when the design doesn't say and something has to be measured.
    fn new(d: &Drag, half: Vec2, or: Area) -> Grip {
        let measured = d.input.is_some() || d.steps.is_some();
        Grip {
            axis: d.axis,
            within: d
                .within
                .map(|r| Area::inside(r, half))
                .or(measured.then_some(or)),
            input: d.input.clone(),
            gaps: d.steps.map(|n| (n.clamp(2, 10_000) - 1) as f32),
            back: d.back,
            seen: 0.0,
        }
    }

    /// `p` where this can go, with `rest`'s place along an axis it can't move on.
    fn allow(&self, p: Vec2, rest: Vec2) -> Vec2 {
        let q = self.within.map_or(p, |a| a.clamp(p));
        Vec2::new(
            if self.axis == Axis::Y { rest.x } else { q.x },
            if self.axis == Axis::X { rest.y } else { q.y },
        )
    }

    /// The nearest place to rest.
    fn nearest(&self, p: Vec2, rest: Vec2) -> Vec2 {
        let mut p = self.allow(p, rest);
        if let (Some(a), Some(gaps)) = (self.within, self.gaps) {
            let stop = |v: f32, lo: f32, hi: f32| {
                if hi > lo {
                    lo + (hi - lo) * libm::roundf((v - lo) / (hi - lo) * gaps) / gaps
                } else {
                    lo
                }
            };
            if self.axis != Axis::Y {
                p.x = stop(p.x, a.min.x, a.max.x);
            }
            if self.axis != Axis::X {
                p.y = stop(p.y, a.min.y, a.max.y);
            }
        }
        p
    }

    /// The part of `within` that the input measures.
    fn span(&self) -> (f32, f32) {
        match (self.within, self.axis) {
            (Some(a), Axis::Y) => (a.min.y, a.max.y),
            (Some(a), _) => (a.min.x, a.max.x),
            _ => (0.0, 0.0),
        }
    }

    /// How far along `p` is, 0 to 1. At rest on a stop it's that stop's exact value, so a rule can ask for it.
    fn value(&self, p: Vec2, resting: bool) -> f64 {
        let (lo, hi) = self.span();
        let v = if self.axis == Axis::Y { p.y } else { p.x };
        if hi <= lo {
            return 0.0;
        }
        let k = ((v - lo) / (hi - lo)).clamp(0.0, 1.0);
        match self.gaps {
            Some(g) if resting && (k * g - libm::roundf(k * g)).abs() < 1e-3 => {
                libm::roundf(k * g) as f64 / g as f64
            }
            _ => k as f64,
        }
    }

    /// `rest`, moved to where the input is at `v`.
    fn place(&self, v: f64, mut rest: Vec2) -> Vec2 {
        let (lo, hi) = self.span();
        let at = lo + (hi - lo) * share(v as f32);
        if self.axis == Axis::Y {
            rest.y = at;
        } else {
            rest.x = at;
        }
        rest
    }
}

/// Kept from 0 to 1. Anything that isn't a number is 0.
#[allow(clippy::manual_clamp)]
fn share(v: f32) -> f32 {
    v.max(0.0).min(1.0)
}

/// A `bind`, and where its property is now on the way to where the input says.
#[derive(Debug, Clone)]
struct Tie {
    def: Bind,
    now: f32,
    speed: f32,
}

impl Tie {
    fn goal(&self, inputs: &HashMap<String, f64>) -> f32 {
        let v = inputs.get(&self.def.input).copied().unwrap_or(0.0) as f32;
        let ([a, b], [from, to]) = (self.def.from, self.def.to);
        let k = if a == b {
            (v >= b) as u8 as f32
        } else {
            share((v - a) / (b - a))
        };
        if k == 1.0 {
            to
        } else {
            from + (to - from) * k
        }
    }

    fn settle(&mut self, inputs: &HashMap<String, f64>) {
        (self.now, self.speed) = (self.goal(inputs), 0.0);
    }

    /// One fixed step of a spring that never overshoots from rest. Returns whether it's still on its way.
    fn step(&mut self, inputs: &HashMap<String, f64>, reduce_motion: bool) -> bool {
        let goal = self.goal(inputs);
        if self.now == goal && self.speed == 0.0 {
            return false;
        }
        let time = self.def.time.unwrap_or(0.3);
        let near = (self.def.to[1] - self.def.to[0]).abs() * 1e-4;
        if !reduce_motion && time > 0.0 {
            // Worked out exactly rather than added up, so a very short `time` is safe too.
            let w = 6.0 / time;
            let (off, fade) = (self.now - goal, libm::expf(-w * DT));
            let push = (self.speed + w * off) * DT;
            self.speed = (self.speed - w * push) * fade;
            self.now = goal + (off + push) * fade;
            if (self.now - goal).abs() > near || self.speed.abs() > near * 10.0 {
                return true;
            }
        }
        (self.now, self.speed) = (goal, 0.0);
        false
    }
}

/// What the rest of the scene tells a node each step.
struct Ctx<'a> {
    t: f32,
    step: u64,
    pointer: Vec2,
    present: bool,
    pointer_still: f32,
    inputs: &'a HashMap<String, f64>,
    reduce_motion: bool,
}

#[derive(Debug, Clone)]
pub struct NodeSim {
    pub id: String,
    /// As designed, and as its mood has it.
    nature: Personality,
    personality: Personality,
    tuning: Tuning,
    moods: Option<Moods>,
    mood: Mood,
    /// Keeps idle drift from jumping when its speed changes.
    drift: f32,
    /// Where it rests: as designed, until it's dragged somewhere else.
    home: Vec2,
    /// Where it was designed. Its parts keep their places around this point.
    origin: Vec2,
    half: Vec2,
    area: Option<Area>,
    grip: Option<Grip>,
    /// Where a finger has it.
    held: Option<Vec2>,
    ties: Vec<Tie>,
    stops: bool,
    slots: Vec<Slot>,
    rules: Vec<Rule>,
    rule_held: Vec<bool>,
    press_state: String,
    state: String,
    seed: u32,
    rng: Rng,

    pos: Vec2,
    /// `pos` after following its parent.
    drawn_at: Vec2,
    vel: Vec2,
    target: Vec2,
    seen: Vec2,
    had_pointer: bool,
    interest: f32,
    dodge: Option<Vec2>,
    since_safe: f32,
    look: Vec2,
    look_vel: Vec2,
    squash: f32,
    squash_vel: f32,
    rot: f32,
    rot_vel: f32,
    /// Fixed rotation from the design, in radians.
    tilt: f32,
    blink_left: f32,
    next_blink: f32,
    /// Where in the breath it is (0..1), and how much breathing shows (0 moving, 1 at rest).
    breath_phase: f32,
    breath: f32,
    awake: bool,

    design: Pose,
    states: Vec<(String, StateLook)>,
    curves: Vec<Curve>,
    /// The change of look under way: from, to, and how far (0..1).
    pose_from: Pose,
    pose_to: Pose,
    pose_k: f32,
    pose_state: String,
}

const BLINK_LEN: f32 = 0.14;

impl NodeSim {
    fn slot(&self, id: &str) -> Option<&Slot> {
        self.slots.iter().find(|s| s.enabled && s.kind.name() == id)
    }

    fn on(&self, kind: &str) -> bool {
        self.slot(kind).is_some()
    }

    fn holds(&self, c: &Condition, inputs: &HashMap<String, f64>, hovered: bool) -> bool {
        match c {
            Condition::Input { input, is } => {
                let v = inputs.get(input).copied().unwrap_or(0.0);
                match is {
                    serde_json::Value::Bool(b) => (v != 0.0) == *b,
                    serde_json::Value::Number(n) => {
                        n.as_f64().is_some_and(|n| (v - n).abs() < 1e-9)
                    }
                    // What another input holds.
                    serde_json::Value::Object(o) => o
                        .get("input")
                        .and_then(|i| i.as_str())
                        .is_some_and(|i| (v - inputs.get(i).copied().unwrap_or(0.0)).abs() < 1e-9),
                    _ => false,
                }
            }
            Condition::State { state } => &self.state == state,
            Condition::Hover { hover } => hovered == *hover,
            Condition::Mood { mood } => self.mood.holds(*mood),
            Condition::Press { .. } | Condition::Swipe { .. } => false,
        }
    }

    fn apply(
        &mut self,
        a: &Action,
        rule: (usize, usize),
        edge: bool,
        level_state: &mut Option<String>,
        outbox: &mut Outbox,
    ) {
        match a {
            Action::Enable { enable } => self.set_enabled(enable, true),
            Action::Disable { disable } => self.set_enabled(disable, false),
            Action::State { state } => *level_state = Some(state.clone()),
            Action::Emit { emit } => {
                if edge {
                    outbox.events.push_back(format!("{}:{}", self.id, emit));
                }
            }
            Action::Impulse { impulse } => {
                if edge {
                    self.vel += Vec2::new(impulse[0], impulse[1]);
                }
            }
            Action::Feel { feel } => {
                if edge && outbox.feel.is_none() {
                    outbox.feel = Some(*feel);
                }
            }
            Action::Pop { pop } => {
                if edge {
                    self.squash_vel += 4.0 * pop.clamp(-3.0, 3.0);
                }
            }
            Action::Play { play } => {
                if edge {
                    outbox.timelines.push((play.clone(), true));
                }
            }
            Action::Stop { stop } => {
                if edge {
                    outbox.timelines.push((stop.clone(), false));
                }
            }
            Action::Set { set, to, after } => {
                if edge {
                    let change = match to {
                        To::Bool(b) => Change::To(*b as u8 as f64),
                        To::Number(n) => Change::To(*n),
                        To::Flip(Flip::Flip) => Change::Flip,
                        To::Input { input } => Change::Copy(input.clone()),
                    };
                    outbox.set(&self.id, rule, set, change, *after);
                }
            }
            Action::Add { set, by, after } => {
                if edge {
                    outbox.set(&self.id, rule, set, Change::By(*by), *after);
                }
            }
        }
    }

    fn set_enabled(&mut self, id: &str, on: bool) {
        for s in self.slots.iter_mut().filter(|s| s.id == id) {
            s.enabled = on;
        }
    }

    /// Rules whose `when` is an input or a state: their actions apply while it holds.
    fn run_level_rules(
        &mut self,
        inputs: &HashMap<String, f64>,
        hovered: bool,
        outbox: &mut Outbox,
    ) {
        for s in &mut self.slots {
            s.enabled = s.base_enabled;
        }
        let mut level_state = None;
        let rules = std::mem::take(&mut self.rules);
        for (i, rule) in rules.iter().enumerate() {
            if matches!(rule.when, Condition::Press { .. } | Condition::Swipe { .. }) {
                continue;
            }
            let now = self.holds(&rule.when, inputs, hovered)
                && rule.only_if.iter().all(|c| self.holds(c, inputs, hovered));
            let edge = now && !self.rule_held[i];
            self.rule_held[i] = now;
            if now {
                for (j, a) in rule.then.iter().enumerate() {
                    self.apply(a, (i, j), edge, &mut level_state, outbox);
                }
            }
        }
        self.rules = rules;
        self.state = level_state.unwrap_or_else(|| self.press_state.clone());
    }

    /// Runs what a press does. Says whether anything answered it.
    fn press(&mut self, inputs: &HashMap<String, f64>, outbox: &mut Outbox) -> bool {
        let answered = self.run_once(inputs, outbox, |w| {
            matches!(w, Condition::Press { press: true })
        });
        self.awake = true;
        if let Some(can) = &self.moods {
            self.mood.press(can);
        }
        answered
    }

    /// Runs what a swipe across this node does. Says whether anything answered it.
    fn swipe(&mut self, way: Way, inputs: &HashMap<String, f64>, outbox: &mut Outbox) -> bool {
        let answered = self.run_once(
            inputs,
            outbox,
            |w| matches!(w, Condition::Swipe { swipe } if *swipe == way),
        );
        self.awake |= answered;
        answered
    }

    /// Runs the rules whose `when` is something that happens once, like a press.
    fn run_once(
        &mut self,
        inputs: &HashMap<String, f64>,
        outbox: &mut Outbox,
        fits: impl Fn(&Condition) -> bool,
    ) -> bool {
        let rules = std::mem::take(&mut self.rules);
        // Decide which rules run before any of them acts, so "on, then off" and
        // "off, then on" can't both answer the same press.
        let run: Vec<(usize, &Rule)> = rules
            .iter()
            .enumerate()
            .filter(|(_, r)| fits(&r.when) && r.only_if.iter().all(|c| self.holds(c, inputs, true)))
            .collect();
        let answered = !run.is_empty();
        for (i, rule) in run {
            let mut st = None;
            for (j, a) in rule.then.iter().enumerate() {
                self.apply(a, (i, j), true, &mut st, outbox);
            }
            if let Some(s) = st {
                self.press_state = s.clone();
                self.state = s;
            }
        }
        self.rules = rules;
        answered
    }

    fn set_personality(&mut self, p: Personality, t: f32) {
        self.personality = p;
        let was = self.tuning.idle_speed;
        self.tuning = p.tuning();
        self.drift += t * (was - self.tuning.idle_speed);
    }

    /// Set out for the look of the current state.
    fn take_pose(&mut self) {
        self.pose_from = self.state_pose();
        self.pose_k = 0.0;
        self.pose_state = self.state.clone();
        self.pose_to = match self.look_of_state() {
            Some(s) => Pose::for_state(&self.design, s),
            None => self.design,
        };
    }

    /// Move toward the look of the current state. Returns whether it's still changing.
    fn step_pose(&mut self, reduce_motion: bool) -> bool {
        if self.pose_state != self.state {
            self.take_pose();
        }
        if self.pose_k >= 1.0 {
            return false;
        }
        let secs = self.look_of_state().and_then(|s| s.duration);
        let secs = secs.unwrap_or(0.25);
        if reduce_motion || secs <= 0.0 || self.pose_from == self.pose_to {
            self.pose_k = 1.0;
        } else {
            self.pose_k = (self.pose_k + DT / secs).min(1.0);
        }
        self.pose_k < 1.0
    }

    fn look_of_state(&self) -> Option<&StateLook> {
        self.states
            .iter()
            .find(|(name, _)| *name == self.pose_state)
            .map(|(_, s)| s)
    }

    fn state_pose(&self) -> Pose {
        if self.pose_k >= 1.0 {
            return self.pose_to;
        }
        let ease = self.look_of_state().and_then(|s| s.ease);
        Pose::mix(
            &self.pose_from,
            &self.pose_to,
            ease.unwrap_or_default().at(self.pose_k),
        )
    }

    /// Start where the inputs say, with nothing on its way.
    fn settle(&mut self, inputs: &HashMap<String, f64>) {
        for t in &mut self.ties {
            t.settle(inputs);
        }
        self.follow_input(inputs, true);
        if self.grip.is_some() {
            self.pos = self.home;
        }
    }

    /// The app or a rule changed the input this node is dragged along: that's its place now.
    fn follow_input(&mut self, inputs: &HashMap<String, f64>, first: bool) {
        let Some(g) = &mut self.grip else { return };
        let Some(v) = g.input.as_ref().and_then(|i| inputs.get(i)).copied() else {
            return;
        };
        if (first || v != g.seen) && self.held.is_none() {
            g.seen = v;
            self.home = g.place(v, self.home);
        }
    }

    /// Is the point inside the node's box, where it is drawn right now?
    fn contains(&self, p: Vec2) -> bool {
        let d = p - self.drawn_at;
        let (sin, cos) = (libm::sinf(self.tilt), libm::cosf(self.tilt));
        let (x, y) = (d.x * cos + d.y * sin, d.y * cos - d.x * sin);
        x.abs() <= self.half.x && y.abs() <= self.half.y
    }

    /// A press lands at once, with no approach to notice. Run straight away, or
    /// a tap shorter than one step would go unseen.
    fn startle(&mut self, p: Vec2) {
        let Some(BehaviorKind::Avoid { radius }) = self.slot("avoid").map(|s| &s.kind) else {
            return;
        };
        let r = radius.unwrap_or(90.0) * self.tuning.avoid_scale;
        if self.pos.dist(p) < r {
            self.seen = p;
            self.had_pointer = true;
            self.since_safe = 0.0;
            self.dodge = Some(self.find_escape(p, r));
            self.awake = true;
        }
    }

    /// Pick the nearest spot that is at least `r` from the pointer, inside the area.
    fn find_escape(&self, p: Vec2, r: f32) -> Vec2 {
        let area = self.area;
        let clamp = |v: Vec2| area.map_or(v, |a| a.clamp(v));
        let from = self.pos;
        let score = |c: Vec2| {
            // Don't run past the pointer to get there.
            let seg = c - from;
            let t = if seg.len() > 1e-3 {
                (((p.x - from.x) * seg.x + (p.y - from.y) * seg.y)
                    / (seg.x * seg.x + seg.y * seg.y))
                    .clamp(0.0, 1.0)
            } else {
                0.0
            };
            let pass = p.dist(from + seg * t);
            // (If the pointer is already close, any way out will do.)
            let ahead = ((p.dist(from) - r * 0.55) / (r * 0.45)).clamp(0.0, 1.0);
            let crossing = if pass < r * 0.6 && t > 0.0 {
                (r * 0.6 - pass) * 2.0 * ahead
            } else {
                0.0
            };
            c.dist(p).min(r * 2.2) - 0.2 * c.dist(from) - 0.05 * c.dist(self.home) - crossing
        };
        let mut best = clamp(self.pos);
        let mut best_score = score(best);
        let consider = |c: Vec2, best: &mut Vec2, best_score: &mut f32| {
            let c = clamp(c);
            let s = score(c);
            if s > *best_score {
                *best = c;
                *best_score = s;
            }
        };
        for i in 0..24 {
            let a = i as f32 * (core::f32::consts::TAU / 24.0);
            let dir = Vec2::new(libm::cosf(a), libm::sinf(a));
            for reach in [1.25, 2.4] {
                consider(p + dir * (r * reach), &mut best, &mut best_score);
            }
        }
        if let Some(a) = area {
            for c in [
                a.min,
                a.max,
                Vec2::new(a.min.x, a.max.y),
                Vec2::new(a.max.x, a.min.y),
                a.center(),
            ] {
                consider(c, &mut best, &mut best_score);
            }
        }
        best
    }

    /// Position spring (semi-implicit Euler: stable at this step size).
    /// Dodging uses a much snappier spring than settling: it has to beat a hand.
    fn spring_to(&mut self, target: Vec2) {
        let tn = self.tuning;
        let (k, c) = if self.dodge.is_some() {
            (tn.stiffness * 4.0, tn.damping * 2.0)
        } else {
            (tn.stiffness, tn.damping)
        };
        let acc = (target - self.pos) * k - self.vel * c;
        self.vel += acc * DT;
        let speed = self.vel.len();
        if speed > 6000.0 {
            self.vel = self.vel * (6000.0 / speed);
        }
        self.pos += self.vel * DT;
        // What was let go mid-swing stays where it may be dragged.
        if let Some(Grip {
            within: Some(a),
            axis,
            ..
        }) = &self.grip
        {
            let kept = a.clamp(self.pos);
            if *axis != Axis::Y && kept.x != self.pos.x {
                (self.pos.x, self.vel.x) = (kept.x, 0.0);
            }
            if *axis != Axis::X && kept.y != self.pos.y {
                (self.pos.y, self.vel.y) = (kept.y, 0.0);
            }
        }
    }

    fn step(&mut self, ctx: &Ctx, outbox: &mut Outbox) {
        self.follow_input(ctx.inputs, false);
        let hovered = ctx.present && self.contains(ctx.pointer);
        self.run_level_rules(ctx.inputs, hovered, outbox);
        if ctx.reduce_motion {
            for s in &mut self.slots {
                s.enabled = false;
            }
        }
        let mut brewing = false;
        if let Some(can) = self.moods {
            let near = self.tuning.attention_radius;
            let noticed =
                ctx.present && ctx.pointer_still < 0.4 && self.pos.dist(ctx.pointer) < near;
            brewing = self.mood.step(&can, noticed, DT);
            // A tenth of a second is soon enough to feel it.
            if ctx.step.is_multiple_of(12) {
                self.set_personality(self.mood.colour(self.nature, &can), ctx.t);
            }
        }
        let tn = self.tuning;
        let p = self.personality;

        // How the node perceives the pointer: shy and low-energy nodes notice late.
        if ctx.present {
            if self.had_pointer {
                let a = 1.0 - libm::expf(-DT / tn.reaction_delay.max(1e-3));
                self.seen = self.seen.lerp(ctx.pointer, a);
            } else {
                self.seen = ctx.pointer;
            }
        }
        self.had_pointer = ctx.present;
        let to_ptr = self.seen - self.pos;
        let d = to_ptr.len();
        let dir_to_ptr = to_ptr.norm_or(Vec2::new(0.0, -1.0));

        // Interest: rises when the pointer is near and moving, fades when it sits still.
        let attention_radius = match self.slot("attention").map(|s| &s.kind) {
            Some(BehaviorKind::Attention { radius: Some(r) }) => *r,
            _ => tn.attention_radius,
        };
        let attentive = self.on("attention") || self.on("follow");
        let bored = ctx.pointer_still > tn.patience;
        let want = if attentive && ctx.present && d < attention_radius && !bored {
            1.0
        } else {
            0.0
        };
        let rate = if want > self.interest {
            6.0 * (0.5 + p.energy)
        } else {
            1.5
        };
        self.interest =
            (self.interest + (want - self.interest) * (rate * DT).min(1.0)).clamp(0.0, 1.0);

        // Target: home, plus idle drift, plus attention / follow / avoid.
        let mut target = self.home;
        if let Some(Slot {
            kind: BehaviorKind::Idle { wander, .. },
            ..
        }) = self.slot("idle")
        {
            let amp = wander.unwrap_or(tn.idle_amp)
                * if attentive {
                    1.0 + 2.0 * (1.0 - self.interest)
                } else {
                    1.0
                };
            let s = ctx.t * tn.idle_speed + self.drift;
            target += Vec2::new(
                noise1(self.seed, s),
                noise1(self.seed ^ 0x5bd1_e995, s * 0.9 + 17.0),
            ) * amp;
        }
        if let (
            true,
            Some(Slot {
                kind: BehaviorKind::Follow { gap },
                ..
            }),
        ) = (ctx.present, self.slot("follow"))
        {
            let gap = gap.unwrap_or(70.0) * tn.gap_scale;
            let desired = self.seen - dir_to_ptr * gap;
            let strength = self.interest * (0.3 + 0.7 * tn.approach).clamp(0.05, 1.0);
            target = target.lerp(desired, strength);
        } else if ctx.present && self.on("attention") {
            target += dir_to_ptr * (16.0 * tn.approach * self.interest);
        }

        let avoid_radius = match self.slot("avoid").map(|s| &s.kind) {
            Some(BehaviorKind::Avoid { radius }) => Some(radius.unwrap_or(90.0) * tn.avoid_scale),
            _ => None,
        };
        match (avoid_radius, ctx.present) {
            (Some(r), true) => {
                let threatened = self.home.dist(self.seen) < r || self.pos.dist(self.seen) < r;
                if threatened {
                    self.since_safe = 0.0;
                } else {
                    self.since_safe += DT;
                }
                if threatened || self.dodge.is_some() {
                    if self.since_safe > tn.peek_delay {
                        self.dodge = None; // peek back home
                    } else {
                        let stale = self.dodge.is_none_or(|s| s.dist(self.seen) < r * 0.9);
                        if stale {
                            self.dodge = Some(self.find_escape(self.seen, r));
                        }
                        target = self.dodge.unwrap_or(target);
                    }
                }
            }
            (Some(_), false) => {
                self.since_safe += DT;
                if self.since_safe > tn.peek_delay {
                    self.dodge = None;
                }
                if let Some(s) = self.dodge {
                    target = s;
                }
            }
            (None, _) => {
                self.dodge = None;
                self.since_safe = 0.0;
            }
        }
        if let Some(at) = self.held {
            self.dodge = None;
            target = at;
        }
        if let Some(a) = self.area {
            target = a.clamp(target);
        }
        self.target = target;

        if ctx.reduce_motion {
            self.pos = target;
            self.vel = Vec2::ZERO;
            self.squash = 0.0;
            self.squash_vel = 0.0;
            self.rot = 0.0;
            self.rot_vel = 0.0;
            self.look = Vec2::ZERO;
            self.look_vel = Vec2::ZERO;
            self.blink_left = 0.0;
            self.breath = 0.0;
            self.breath_phase = 0.0;
            self.awake = false;
            return;
        }

        if self.held.is_some() {
            // In the hand: no spring. The speed is smoothed, since fingers report less often than we step.
            let was = self.pos;
            let free = self.grip.as_ref().map_or(Axis::Both, |g| g.axis);
            let ease =
                |now: f32, to: f32, free: bool| if free { to } else { now + (to - now) * 0.15 };
            self.pos = Vec2::new(
                ease(was.x, target.x, free != Axis::Y),
                ease(was.y, target.y, free != Axis::X),
            );
            self.vel = self.vel.lerp((self.pos - was) * (1.0 / DT), 0.15);
        } else {
            self.spring_to(target);
        }

        // Bounds: bounce off the edges and squash against them.
        let squash_amount = match self.slot("squash").map(|s| &s.kind) {
            Some(BehaviorKind::Squash { amount }) => Some(amount.unwrap_or(1.0)),
            _ => None,
        };
        let (mut hit_x, mut hit_y) = (0.0f32, 0.0f32);
        if let Some(a) = self.area {
            if self.pos.x < a.min.x {
                hit_x = -self.vel.x;
                self.pos.x = a.min.x;
                self.vel.x = hit_x.max(0.0) * tn.restitution;
            } else if self.pos.x > a.max.x {
                hit_x = self.vel.x;
                self.pos.x = a.max.x;
                self.vel.x = -hit_x.max(0.0) * tn.restitution;
            }
            if self.pos.y < a.min.y {
                hit_y = -self.vel.y;
                self.pos.y = a.min.y;
                self.vel.y = hit_y.max(0.0) * tn.restitution;
            } else if self.pos.y > a.max.y {
                hit_y = self.vel.y;
                self.pos.y = a.max.y;
                self.vel.y = -hit_y.max(0.0) * tn.restitution;
            }
        }

        // Squash and stretch: a jiggly spring, kicked by impacts.
        if let Some(amount) = squash_amount {
            self.squash_vel += (hit_y.max(0.0) - hit_x.max(0.0)) * 0.006 * amount;
        }
        let a = -tn.squash_stiffness * self.squash - tn.squash_damping * self.squash_vel;
        self.squash_vel += a * DT;
        self.squash = (self.squash + self.squash_vel * DT).clamp(-0.4, 0.4);

        // Lean into the motion.
        let lean = if squash_amount.is_some() {
            (self.vel.x * 0.0005 * (0.5 + p.playfulness)).clamp(-0.3, 0.3)
        } else {
            0.0
        };
        let rot_acc = (lean - self.rot) * 140.0 - self.rot_vel * 2.0 * 0.55 * libm::sqrtf(140.0);
        self.rot_vel += rot_acc * DT;
        self.rot += self.rot_vel * DT;

        // Eyes: look at the pointer while interested, otherwise drift.
        let look_target = if self.interest > 0.02 {
            dir_to_ptr * ((d / 120.0).min(1.0) * self.interest)
        } else if self.on("idle") {
            let s = ctx.t * 0.35;
            Vec2::new(
                noise1(self.seed ^ 0xa1, s),
                noise1(self.seed ^ 0xb2, s + 5.0) * 0.5,
            ) * 0.6
        } else {
            Vec2::ZERO
        };
        let lk = 160.0 * (0.5 + p.energy);
        let look_acc =
            (look_target - self.look) * lk - self.look_vel * (2.0 * 0.75 * libm::sqrtf(lk));
        self.look_vel += look_acc * DT;
        self.look += self.look_vel * DT;

        // Blinks and fidgets.
        let idle_blink = matches!(
            self.slot("idle").map(|s| &s.kind),
            Some(BehaviorKind::Idle { blink: true, .. })
        );
        if self.blink_left > 0.0 {
            self.blink_left -= DT;
        } else if idle_blink && ctx.t >= self.next_blink {
            self.blink_left = BLINK_LEN;
            self.next_blink = ctx.t + tn.blink_gap * (0.4 + 1.2 * self.rng.next_f32());
        }
        if self.on("idle") && self.rng.next_f32() < tn.fidget_rate * DT {
            let a = self.rng.next_f32() * core::f32::consts::TAU;
            self.vel += Vec2::new(libm::cosf(a), libm::sinf(a)) * (60.0 + 160.0 * p.playfulness);
            if squash_amount.is_some() {
                self.squash_vel += (self.rng.next_f32() - 0.5) * 3.0 * p.playfulness;
            }
        }

        // Breathing: only at rest. It stops quickly when startled, returns gently.
        if self.on("breathe") {
            let resting = self.dodge.is_none() && self.vel.len() < 20.0;
            let (goal, rate) = if resting { (1.0, 2.0) } else { (0.0, 10.0) };
            self.breath += (goal - self.breath) * rate * DT;
            self.breath_phase = (self.breath_phase + tn.breath_rate * DT) % 1.0;
        } else {
            self.breath = 0.0;
            self.breath_phase = 0.0;
        }

        let settling = self.vel.len() > 0.5
            || (target - self.pos).len() > 0.3
            || self.squash.abs() > 1e-3
            || self.squash_vel.abs() > 1e-2
            || self.rot.abs() > 1e-3
            || self.rot_vel.abs() > 1e-2
            || (look_target - self.look).len() > 1e-3
            || self.look_vel.len() > 1e-2
            || self.blink_left > 0.0
            || (want - self.interest).abs() > 1e-3;
        let waiting = self.on("idle")
            || self.on("breathe")
            || (attentive && ctx.present && ctx.pointer_still <= tn.patience + DT)
            || self.dodge.is_some();
        self.awake = settling || waiting || brewing;
        if !self.awake {
            // Settled: land exactly on the target so the frame is stable.
            self.pos = target;
            self.vel = Vec2::ZERO;
        }
    }

    fn write(&self, playheads: &[Playhead], o: &mut [f32]) {
        let mut pose = self.state_pose();
        for c in &self.curves {
            if let Some(t) = playheads[c.timeline].at {
                pose.apply(c.property, &c.at(t));
            }
        }
        for t in &self.ties {
            pose.apply(t.def.property, &Sample::Number(t.now));
        }
        let k = match self.slot("squash").map(|s| &s.kind) {
            Some(BehaviorKind::Squash { amount }) => amount.unwrap_or(1.0) * 0.00012,
            _ => 0.0,
        };
        let (vx, vy) = (
            (self.vel.x * k).abs().min(0.25),
            (self.vel.y * k).abs().min(0.25),
        );
        let blink = if self.blink_left > 0.0 {
            let ph = 1.0 - self.blink_left / BLINK_LEN;
            1.0 - (2.0 * ph - 1.0).abs()
        } else {
            0.0
        };
        o[out::X] = self.pos.x + pose.x;
        o[out::Y] = self.pos.y + pose.y;
        let breath = match self.slot("breathe").map(|s| &s.kind) {
            Some(BehaviorKind::Breathe { amount }) => {
                let swell = 0.5 - 0.5 * libm::cosf(self.breath_phase * core::f32::consts::TAU);
                amount.unwrap_or(1.0) * self.breath * swell
            }
            _ => 0.0,
        };
        o[out::SCALE_X] =
            pose.scale_x * (1.0 + self.squash) * (1.0 + vx - 0.5 * vy) * (1.0 + 0.035 * breath);
        o[out::SCALE_Y] = pose.scale_y
            * (1.0 - 0.9 * self.squash)
            * (1.0 + vy - 0.5 * vx)
            * (1.0 + 0.06 * breath);
        o[out::ROTATION] = self.rot + self.tilt + pose.rotation;
        o[out::LOOK_X] = self.look.x;
        o[out::LOOK_Y] = self.look.y;
        o[out::BLINK] = blink;
        o[out::INTEREST] = self.interest;
        o[out::AWAKE] = if self.awake { 1.0 } else { 0.0 };
        o[out::OPACITY] = pose.opacity;
        o[out::FILL..out::FILL + 4].copy_from_slice(&pose.fill);
        o[out::STROKE..out::STROKE + 4].copy_from_slice(&pose.stroke);
        o[out::TEXT..out::TEXT + 4].copy_from_slice(&pose.text);
        o[out::WRITE] = pose.write;
    }
}

/// A `rig` with its parent looked up.
struct Joint {
    parent: usize,
    look: f32,
    blink: bool,
    swing: Option<Swing>,
}

/// A part hanging from a hinge: a damped pendulum, pushed by how its hinge
/// moves. Parts hung from each other make a tail.
struct Swing {
    /// From the part's centre to its hinge, in its own unturned pixels.
    hinge: Vec2,
    stiffness: f32,
    damping: f32,
    /// How much of the hinge's movement it feels, and the furthest it bends.
    weight: f32,
    most: f32,
    angle: f32,
    speed: f32,
    /// Where the hinge, the part's centre and the parent's turn were last drawn.
    hinge_at: Vec2,
    arm: Vec2,
    turn: f32,
    /// The hinge's place, the turn, and both of their speeds at the last step.
    last: Option<(Vec2, f32, Vec2, f32)>,
}

impl Swing {
    /// `chained`: hung from another swinging part. A real tail pulls back on
    /// itself, which this doesn't work out, so without the extra damping each
    /// piece would whip the next one harder and it would never settle.
    fn new(sway: f32, hinge: Vec2, chained: bool) -> Swing {
        let sway = sway.clamp(0.0, 1.0);
        // From a stiff ear (5 swings a second) to a loose tail (1.3).
        let w = std::f32::consts::TAU * (5.0 - 3.7 * sway);
        Swing {
            hinge,
            stiffness: w * w,
            damping: 2.0 * (0.34 - 0.2 * sway + if chained { 0.4 } else { 0.0 }) * w,
            weight: if chained { 0.5 } else { 1.0 },
            most: if chained { 0.7 } else { 1.2 },
            angle: 0.0,
            speed: 0.0,
            hinge_at: Vec2::ZERO,
            arm: Vec2::ZERO,
            turn: 0.0,
            last: None,
        }
    }

    /// One fixed step. Returns whether it's still swinging.
    fn step(&mut self, reduce_motion: bool) -> bool {
        let (at, turn) = (self.hinge_at, self.turn);
        let (was, was_turn, was_vel, was_spin) = self.last.unwrap_or((at, turn, Vec2::ZERO, 0.0));
        let (vel, spin) = ((at - was) * (1.0 / DT), (turn - was_turn) / DT);
        self.last = Some((at, turn, vel, spin));
        if reduce_motion {
            (self.angle, self.speed) = (0.0, 0.0);
            return false;
        }
        // The part's weight stays behind when the hinge speeds up. A jump
        // (a state with no duration, a scrubbed timeline) counts as a shove.
        let mut push = vel - was_vel;
        if push.len() > 400.0 {
            push = push * (400.0 / push.len());
        }
        let arm = self.arm;
        let reach = (arm.x * arm.x + arm.y * arm.y).max(64.0);
        let turned = (spin - was_spin).clamp(-8.0, 8.0);
        self.speed -= self.weight * ((arm.x * push.y - arm.y * push.x) / reach + turned);
        self.speed -= (self.stiffness * self.angle + self.damping * self.speed) * DT;
        self.angle += self.speed * DT;
        if self.angle.abs() > self.most {
            self.angle = self.angle.clamp(-self.most, self.most);
            self.speed *= -0.3;
        }
        if self.angle.abs() < 0.0008 && self.speed.abs() < 0.008 {
            (self.angle, self.speed) = (0.0, 0.0);
            return false;
        }
        true
    }
}

/// A press that hasn't been let go yet.
/// Something whose parts move inside it: a frame, or the screen itself.
struct Scroller {
    axis: Axis,
    /// The input that says how far it has scrolled, in pixels.
    input: String,
    /// How far it can go.
    most: f32,
    /// Pixels a second, after a flick. Measured while the finger moves.
    speed: f32,
    last: f32,
}

impl Scroller {
    fn new(axis: Axis, input: String, most: f32) -> Scroller {
        Scroller {
            axis,
            input,
            most: most.max(0.0),
            speed: 0.0,
            last: 0.0,
        }
    }
    fn at(&self, inputs: &HashMap<String, f64>) -> f32 {
        (inputs.get(&self.input).copied().unwrap_or(0.0) as f32).clamp(0.0, self.most)
    }
    /// How far its parts are moved.
    fn shift(&self, inputs: &HashMap<String, f64>) -> Vec2 {
        let at = self.at(inputs);
        match self.axis {
            Axis::X => Vec2::new(at, 0.0),
            _ => Vec2::new(0.0, at),
        }
    }
    /// The part of a movement it follows.
    fn along(&self, d: Vec2) -> f32 {
        match self.axis {
            Axis::X => d.x,
            _ => d.y,
        }
    }
    /// Move to `to`. Returns whether it moved.
    fn go(&self, inputs: &mut HashMap<String, f64>, to: f32) -> bool {
        let to = to.clamp(0.0, self.most);
        match inputs.get_mut(&self.input) {
            Some(v) if (*v as f32 - to).abs() > 1e-3 => {
                *v = to as f64;
                true
            }
            _ => false,
        }
    }
}

fn pick<'a>(
    scrollers: &'a [Option<Scroller>],
    screen: &'a Option<Scroller>,
    w: Scrolls,
) -> Option<&'a Scroller> {
    match w {
        Scrolls::Node(i) => scrollers.get(i)?.as_ref(),
        Scrolls::Screen => screen.as_ref(),
    }
}

/// Which scroller: a node's, or the screen's.
#[derive(Debug, Clone, Copy, PartialEq)]
enum Scrolls {
    Node(usize),
    Screen,
}

/// Far enough, and mostly one way, to be a swipe that way.
fn swept(d: Vec2) -> Option<Way> {
    const FAR: f32 = 40.0;
    let (ax, ay) = (d.x.abs(), d.y.abs());
    if ax >= FAR && ax > ay * 1.5 {
        Some(if d.x < 0.0 { Way::Left } else { Way::Right })
    } else if ay >= FAR && ay > ax * 1.5 {
        Some(if d.y < 0.0 { Way::Up } else { Way::Down })
    } else {
        None
    }
}

struct Touch {
    from: Vec2,
    /// It moved at all, and it moved too far to be a tap.
    stirred: bool,
    far: bool,
    /// Draggable nodes under it. Their press rules wait, to see whether it's a drag.
    waiting: Vec<usize>,
    /// The node in the hand, and how far its place is from the finger.
    held: Option<(usize, Vec2)>,
    /// What scrolls if the finger moves, and where it was. Presses wait for the lift.
    scroll: Option<(Scrolls, f32)>,
    /// The finger has moved far enough that it is scrolling, not pressing.
    scrolling: bool,
    /// Nodes pressed, whose press rules run when the finger lifts without scrolling.
    later: Vec<usize>,
    /// Every node under it, for a swipe.
    under: Vec<usize>,
}

/// A loaded document, ready to step.
pub struct Scene {
    pub doc: Document,
    nodes: Vec<NodeSim>,
    rigs: Vec<Option<Joint>>,
    /// Node indexes with every parent before its parts.
    order: Vec<usize>,
    inputs: HashMap<String, f64>,
    triggers: Vec<String>,
    pointer: Vec2,
    last_pointer: Vec2,
    present: bool,
    pointer_still: f32,
    touch: Option<Touch>,
    /// How opaque each node is as designed, with what it's attached to. Empty for files from
    /// before 0.0.6, where a node that fades out can still be pressed.
    designed: Vec<f32>,
    /// Something is dragged along an input or bound to one.
    tied: bool,
    steps: u64,
    acc: f32,
    outbox: Outbox,
    playheads: Vec<Playhead>,
    out: Vec<f32>,
    awake: bool,
    dirty: bool,
    /// Frames whose parts scroll, by node.
    scrollers: Vec<Option<Scroller>>,
    /// The screen, when it is taller than it shows.
    screen: Option<Scroller>,
    /// Stays put when the screen scrolls.
    pinned: Vec<bool>,
    feel: Feel,
}

impl Scene {
    pub fn from_json(text: &str) -> Result<Scene, LoadError> {
        Scene::new(Document::from_json(text)?)
    }

    pub fn new(doc: Document) -> Result<Scene, LoadError> {
        let feel = doc.feel;
        let mut inputs = HashMap::new();
        let mut triggers = Vec::new();
        for i in &doc.inputs {
            let v = match &i.default {
                serde_json::Value::Bool(b) => *b as u8 as f64,
                serde_json::Value::Number(n) => n.as_f64().unwrap_or(0.0),
                _ => 0.0,
            };
            if i.kind == InputKind::Trigger {
                triggers.push(i.id.clone());
            }
            inputs.insert(i.id.clone(), v);
        }
        inputs.entry(REDUCE_MOTION.into()).or_insert(0.0);

        let mut nodes = Vec::with_capacity(doc.nodes.len());
        for n in &doc.nodes {
            let b = n.behavior.clone().unwrap_or_default();
            let personality = Personality::from_def(&b.personality)
                .map_err(|e| LoadError::Invalid(format!("node \"{}\": {e}", n.id)))?;
            let half = Vec2::new(n.look.width.max(0.0) * 0.5, n.look.height.max(0.0) * 0.5);
            let board = Rect {
                x: 0.0,
                y: 0.0,
                width: doc.board.width,
                height: doc.board.height,
            };
            let area = match &b.bounds {
                None => None,
                Some(Bounds::Named(s)) if s == "board" => Some(Area::inside(board, half)),
                Some(Bounds::Named(s)) => {
                    return Err(LoadError::Invalid(format!(
                        "node \"{}\": unknown bounds \"{s}\"",
                        n.id
                    )))
                }
                Some(Bounds::Rect {
                    x,
                    y,
                    width,
                    height,
                }) => {
                    let (x, y, width, height) = (*x, *y, *width, *height);
                    let r = Rect {
                        x,
                        y,
                        width,
                        height,
                    };
                    Some(Area::inside(r, half))
                }
            };
            let grip = n
                .drag
                .as_ref()
                .map(|d| Grip::new(d, half, area.unwrap_or_else(|| Area::inside(board, half))));
            let ties = n.bind.iter().map(|b| Tie {
                def: b.clone(),
                now: 0.0,
                speed: 0.0,
            });
            let ties = ties.collect();
            let slots = b
                .behaviors
                .iter()
                .map(|bh: &Behavior| Slot {
                    id: bh.id().to_string(),
                    kind: bh.kind.clone(),
                    base_enabled: bh.enabled,
                    enabled: bh.enabled,
                })
                .collect();
            let home = Vec2::new(n.look.x, n.look.y);
            let seed = seed_from(&n.id);
            let mut rng = Rng::new(seed);
            let next_blink = 0.5 + 2.0 * rng.next_f32();
            let design = Pose::design(&n.look);
            let curves = n
                .tracks
                .iter()
                .map(|t| Curve::new(t, &doc.timelines, &n.id))
                .collect::<Result<Vec<_>, _>>()?;
            nodes.push(NodeSim {
                id: n.id.clone(),
                nature: personality,
                personality,
                tuning: personality.tuning(),
                moods: b.moods,
                mood: Mood::default(),
                drift: 0.0,
                home,
                origin: home,
                half,
                area,
                grip,
                held: None,
                ties,
                stops: n.stops,
                slots,
                rule_held: vec![false; b.rules.len()],
                rules: b.rules,
                press_state: "idle".into(),
                state: "idle".into(),
                seed,
                rng,
                pos: home,
                drawn_at: home,
                vel: Vec2::ZERO,
                target: home,
                seen: home,
                had_pointer: false,
                interest: 0.0,
                dodge: None,
                since_safe: 0.0,
                look: Vec2::ZERO,
                look_vel: Vec2::ZERO,
                squash: 0.0,
                squash_vel: 0.0,
                rot: 0.0,
                rot_vel: 0.0,
                tilt: n.look.rotation.unwrap_or(0.0).to_radians(),
                blink_left: 0.0,
                next_blink,
                breath_phase: 0.0,
                breath: 0.0,
                awake: true,
                design,
                states: n
                    .states
                    .iter()
                    .map(|(k, v)| (k.clone(), v.clone()))
                    .collect(),
                curves,
                pose_from: design,
                pose_to: design,
                pose_k: 1.0,
                // Not a state: the first step moves into the look of "idle", if it has one.
                pose_state: String::new(),
            });
        }
        let index = |id: &str| doc.nodes.iter().position(|n| n.id == id);
        let rigs: Vec<Option<Joint>> = doc
            .nodes
            .iter()
            .enumerate()
            .map(|(i, n)| {
                n.rig.as_ref().and_then(|r| {
                    index(&r.parent).map(|parent| Joint {
                        parent,
                        look: r.look,
                        blink: r.blink,
                        swing: (r.sway > 0.0).then(|| {
                            let part = &nodes[i];
                            let half = part.half;
                            let hinge = match r.hinge {
                                Some([x, y]) => {
                                    let (x, y) = (x.clamp(-1.0, 1.0), y.clamp(-1.0, 1.0));
                                    Vec2::new(x * half.x, y * half.y)
                                }
                                None => {
                                    let to = nodes[parent].home - part.home;
                                    let (sin, cos) = (libm::sinf(part.tilt), libm::cosf(part.tilt));
                                    Vec2::new(
                                        (to.x * cos + to.y * sin).clamp(-half.x, half.x),
                                        (to.y * cos - to.x * sin).clamp(-half.y, half.y),
                                    )
                                }
                            };
                            let chained = doc.nodes[parent].rig.as_ref();
                            Swing::new(r.sway, hinge, chained.is_some_and(|p| p.sway > 0.0))
                        }),
                    })
                })
            })
            .collect();
        let depth = |mut i: usize| {
            let mut d = 0;
            while let Some(r) = &rigs[i] {
                i = r.parent;
                d += 1;
                if d > rigs.len() {
                    break;
                }
            }
            d
        };
        let mut order: Vec<usize> = (0..nodes.len()).collect();
        order.sort_by_key(|&i| depth(i));
        let mut designed = Vec::new();
        if doc.since([0, 0, 6]) {
            designed = vec![1.0; nodes.len()];
            for &i in &order {
                let above = rigs[i].as_ref().map_or(1.0, |r| designed[r.parent]);
                designed[i] = above * nodes[i].design.opacity;
            }
            // What waits to be shown, like a dialog, mustn't flash up and fade away at the start.
            for n in &mut nodes {
                let idle = n.states.iter().find(|(name, _)| name == "idle");
                if idle.is_some_and(|(_, look)| look.opacity.is_some_and(|o| o < UNSEEN)) {
                    n.take_pose();
                    n.pose_k = 1.0;
                }
            }
        }
        let tied = nodes
            .iter()
            .any(|n| !n.ties.is_empty() || n.grip.as_ref().is_some_and(|g| g.input.is_some()));
        let playheads = doc
            .timelines
            .iter()
            .map(|t| Playhead {
                at: t.autoplay.then_some(0.0),
                playing: t.autoplay,
            })
            .collect();
        let scrollers: Vec<Option<Scroller>> = doc
            .nodes
            .iter()
            .enumerate()
            .map(|(i, n)| {
                let axis = n.scroll?;
                let frame = &nodes[i];
                let end = frame.home + frame.half;
                // How far its parts reach past its far edge.
                let mut most: f32 = 0.0;
                for (j, part) in nodes.iter().enumerate() {
                    let mut k = j;
                    let mut inside = false;
                    for _ in 0..rigs.len() {
                        match &rigs[k] {
                            Some(r) if r.parent == i => {
                                inside = true;
                                break;
                            }
                            Some(r) => k = r.parent,
                            None => break,
                        }
                    }
                    if inside {
                        let far = part.home + part.half - end;
                        most = most.max(if axis == Axis::X { far.x } else { far.y });
                    }
                }
                let id = format!("{}.scroll", n.id);
                inputs.entry(id.clone()).or_insert(0.0);
                Some(Scroller::new(axis, id, most))
            })
            .collect();
        let screen = doc
            .board
            .scroll
            .filter(|&h| h > 0.0 && h < doc.board.height)
            .map(|h| {
                inputs.entry(SCREEN_SCROLL.into()).or_insert(0.0);
                Scroller::new(Axis::Y, SCREEN_SCROLL.into(), doc.board.height - h)
            });
        let pinned = doc.nodes.iter().map(|n| n.fixed).collect();
        let out = vec![0.0; nodes.len() * OUT_STRIDE];
        let mut s = Scene {
            doc,
            nodes,
            rigs,
            order,
            inputs,
            triggers,
            pointer: Vec2::ZERO,
            last_pointer: Vec2::ZERO,
            present: false,
            pointer_still: 0.0,
            touch: None,
            designed,
            tied,
            steps: 0,
            acc: 0.0,
            outbox: Outbox::default(),
            playheads,
            out,
            awake: true,
            dirty: true,
            scrollers,
            screen,
            pinned,
            feel,
        };
        s.settle();
        Ok(s)
    }

    /// Put what follows an input where that input says, at once.
    fn settle(&mut self) {
        for n in &mut self.nodes {
            n.settle(&self.inputs);
        }
        self.write_output();
    }

    pub fn node_count(&self) -> usize {
        self.nodes.len()
    }

    pub fn node_index(&self, id: &str) -> Option<usize> {
        self.nodes.iter().position(|n| n.id == id)
    }

    pub fn node_state(&self, index: usize) -> Option<&str> {
        self.nodes.get(index).map(|n| n.state.as_str())
    }

    pub fn personality(&self, index: usize) -> Option<Personality> {
        self.nodes.get(index).map(|n| n.nature)
    }

    /// The personality as it is now, with its mood.
    pub fn tuned(&self, index: usize) -> Option<Personality> {
        self.nodes.get(index).map(|n| n.personality)
    }

    pub fn mood(&self, index: usize) -> Option<Mood> {
        self.nodes.get(index).map(|n| n.mood)
    }

    pub fn set_personality(&mut self, index: usize, p: Personality) -> bool {
        let t = self.time();
        match self.nodes.get_mut(index) {
            Some(n) => {
                n.nature = p.clamped();
                let now = match &n.moods {
                    Some(can) => n.mood.colour(n.nature, can),
                    None => n.nature,
                };
                n.set_personality(now, t);
                self.dirty = true;
                true
            }
            None => false,
        }
    }

    /// Where the pointer (mouse or finger) is, in board pixels. `present` is
    /// false when it leaves the board or the finger lifts; that also lets go of
    /// what it was dragging.
    pub fn set_pointer(&mut self, x: f32, y: f32, present: bool) {
        let p = Vec2::new(x, y);
        if !present {
            self.let_go();
        } else if let Some(t) = &mut self.touch {
            t.stirred |= p != t.from;
            t.far |= p.dist(t.from) > TAP_SLOP;
            if let Some((which, start)) = t.scroll {
                if t.far && t.held.is_none() {
                    t.scrolling = true;
                    t.later.clear();
                    let from = t.from;
                    if let Some(sc) = pick(&self.scrollers, &self.screen, which) {
                        let to = start - sc.along(p - from);
                        if sc.go(&mut self.inputs, to) {
                            self.dirty = true;
                        }
                    }
                }
            }
        }
        if p != self.pointer || present != self.present {
            self.dirty = true;
        }
        self.pointer = p;
        self.present = present;
    }

    /// Nodes a press at `p` gets to, topmost first, and whether it's on each. One that `stops`
    /// presses keeps them from everything behind it that isn't one of its own parts.
    fn reach(&self, p: Vec2) -> Vec<(usize, bool)> {
        let mut walls: Vec<usize> = Vec::new();
        let mut out = Vec::with_capacity(self.nodes.len());
        for (i, n) in self.nodes.iter().enumerate().rev() {
            if walls.iter().any(|&w| !self.attached(i, w)) {
                continue;
            }
            let hit = n.contains(p) && !self.hidden(i) && self.shown_through(i, p);
            if hit && n.stops && self.drawn_opacity(i) >= UNSEEN {
                walls.push(i);
            }
            out.push((i, hit));
        }
        out
    }

    /// A part of something that scrolls is only there to press inside it.
    fn shown_through(&self, mut i: usize, p: Vec2) -> bool {
        while let Some(r) = &self.rigs[i] {
            i = r.parent;
            if self.scrollers[i].is_some() && !self.nodes[i].contains(p) {
                return false;
            }
        }
        true
    }

    /// The event a scroll sends: `frame:scrolled`, or `screen:scrolled`.
    fn said(&self, which: Scrolls) -> String {
        match which {
            Scrolls::Node(i) => format!("{}:scrolled", self.nodes[i].id),
            Scrolls::Screen => "screen:scrolled".into(),
        }
    }

    fn scroller(&self, which: Scrolls) -> Option<&Scroller> {
        pick(&self.scrollers, &self.screen, which)
    }

    /// What a finger at `p` would scroll: the nearest frame around the topmost node there that
    /// has room to scroll, or else the screen. `axis` picks one that moves that way.
    fn scroller_at(&self, p: Vec2, axis: Option<Axis>) -> Option<Scrolls> {
        let fits = |sc: &Scroller| {
            sc.most > 0.0
                && axis.is_none_or(|a| a == sc.axis || (a == Axis::Y && sc.axis == Axis::Both))
        };
        let top = self
            .reach(p)
            .into_iter()
            .find(|&(_, hit)| hit)
            .map(|(i, _)| i);
        let mut at = top;
        while let Some(i) = at {
            if self.scrollers[i].as_ref().is_some_and(&fits) {
                return Some(Scrolls::Node(i));
            }
            at = self.rigs[i].as_ref().map(|r| r.parent);
        }
        self.screen
            .as_ref()
            .filter(|s| fits(s))
            .map(|_| Scrolls::Screen)
    }

    /// Scroll what is under a point by a wheel's movement. Returns whether anything moved.
    /// When the nearest frame is already at its end, the one around it moves instead.
    pub fn scroll_by(&mut self, x: f32, y: f32, dx: f32, dy: f32) -> bool {
        let p = Vec2::new(x, y);
        let top = self
            .reach(p)
            .into_iter()
            .find(|&(_, hit)| hit)
            .map(|(i, _)| i);
        let mut chain = Vec::new();
        let mut at = top;
        while let Some(i) = at {
            if self.scrollers[i].is_some() {
                chain.push(Scrolls::Node(i));
            }
            at = self.rigs[i].as_ref().map(|r| r.parent);
        }
        chain.push(Scrolls::Screen);
        for which in chain {
            let Some(sc) = self.scroller(which) else {
                continue;
            };
            let by = sc.along(Vec2::new(dx, dy));
            if by == 0.0 {
                continue;
            }
            let to = sc.at(&self.inputs) + by;
            let said = self.said(which);
            let sc = pick(&self.scrollers, &self.screen, which).unwrap();
            if sc.go(&mut self.inputs, to) {
                self.outbox.events.push_back(said);
                self.dirty = true;
                self.write_output();
                return true;
            }
        }
        false
    }

    /// How far something has scrolled: `id` is a node's, or empty for the screen.
    pub fn scrolled(&self, id: &str) -> Option<f32> {
        let sc = if id.is_empty() {
            self.screen.as_ref()
        } else {
            self.scrollers[self.node_index(id)?].as_ref()
        };
        sc.map(|s| s.at(&self.inputs))
    }

    /// Is node `i` a part of `of`, or a part of one of its parts?
    fn attached(&self, mut i: usize, of: usize) -> bool {
        while let Some(r) = &self.rigs[i] {
            i = r.parent;
            if i == of {
                return true;
            }
        }
        false
    }

    fn drawn_opacity(&self, i: usize) -> f32 {
        self.out[i * OUT_STRIDE + out::OPACITY]
    }

    /// Faded out by a state, a timeline or a bind, its own or a parent's. Such a node can't be
    /// pressed. One that was designed see-through can: it's there to be pressed.
    pub fn hidden(&self, i: usize) -> bool {
        self.designed.get(i).is_some_and(|&d| d >= UNSEEN) && self.drawn_opacity(i) < UNSEEN
    }

    /// The node a press at this point would pick up.
    /// Something that scrolls there counts too: the frame, or for the screen its first node.
    pub fn draggable_at(&self, x: f32, y: f32) -> Option<usize> {
        let scrolls = self.screen.is_some() || self.scrollers.iter().any(Option::is_some);
        if !scrolls && self.nodes.iter().all(|n| n.grip.is_none()) {
            return None;
        }
        let hits = self.reach(Vec2::new(x, y));
        let mut held = hits
            .iter()
            .filter(|&&(i, hit)| hit && self.nodes[i].grip.is_some());
        held.next()
            .map(|&(i, _)| i)
            .or_else(|| match self.scroller_at(Vec2::new(x, y), None)? {
                Scrolls::Node(i) => Some(i),
                Scrolls::Screen => (!self.nodes.is_empty()).then_some(0),
            })
    }

    /// The node being dragged.
    /// While a finger scrolls, the frame it scrolls (for the screen, its first node).
    pub fn dragged(&self) -> Option<usize> {
        let t = self.touch.as_ref()?;
        t.held.map(|(i, _)| i).or(match t.scroll {
            Some((Scrolls::Node(i), _)) if t.scrolling => Some(i),
            Some((Scrolls::Screen, _)) if t.scrolling => (!self.nodes.is_empty()).then_some(0),
            _ => None,
        })
    }

    /// Whether a finger is scrolling something now.
    pub fn scrolling(&self) -> bool {
        self.touch.as_ref().is_some_and(|t| t.scrolling)
    }

    /// A press (click or touch-down). Runs the `press` rules of every node
    /// under the point, topmost first, and picks up the first one that can be
    /// dragged. Returns how many events are now waiting.
    pub fn pointer_down(&mut self, x: f32, y: f32) -> usize {
        self.let_go();
        self.set_pointer(x, y, true);
        let p = Vec2::new(x, y);
        let mut waiting = Vec::new();
        let hits = self.reach(p);
        let under: Vec<usize> = hits.iter().filter(|h| h.1).map(|h| h.0).collect();
        let grabs = hits
            .iter()
            .any(|&(i, hit)| hit && self.nodes[i].grip.is_some());
        // Something that may scroll: presses wait to see whether the finger moves.
        let scroll = if grabs {
            None
        } else {
            self.scroller_at(p, None)
                .and_then(|w| self.scroller(w).map(|sc| (w, sc.at(&self.inputs))))
        };
        for sc in self
            .scrollers
            .iter_mut()
            .flatten()
            .chain(self.screen.iter_mut())
        {
            sc.speed = 0.0; // a finger stops a flick
        }
        let mut later = Vec::new();
        let mut answered = false;
        for (i, hit) in hits {
            let n = &mut self.nodes[i];
            if hit && n.grip.is_some() {
                waiting.push(i);
                if waiting.len() == 1 {
                    continue; // in the hand: nothing to run from
                }
            } else if hit && scroll.is_some() {
                later.push(i);
            } else if hit {
                answered |= n.press(&self.inputs, &mut self.outbox);
            }
            n.startle(p);
        }
        let held = waiting.first().map(|&i| {
            let id = &self.nodes[i].id;
            self.outbox.events.push_back(format!("{id}:picked"));
            (i, self.nodes[i].pos - self.to_parent(i, p))
        });
        if let Some((w, at)) = scroll {
            if let Some(sc) = match w {
                Scrolls::Node(i) => self.scrollers[i].as_mut(),
                Scrolls::Screen => self.screen.as_mut(),
            } {
                sc.last = at;
            }
        }
        self.touch = Some(Touch {
            from: p,
            stirred: false,
            far: false,
            waiting,
            held,
            scroll,
            scrolling: false,
            later,
            under,
        });
        self.felt(answered);
        self.dirty = true;
        self.run_timeline_orders();
        self.outbox.events.len()
    }

    /// The press ended here. Lets go of what was dragged; a draggable node that didn't go
    /// anywhere was tapped, and runs its `press` rules now. Returns how many events are waiting.
    pub fn pointer_up(&mut self, x: f32, y: f32) -> usize {
        self.set_pointer(x, y, self.present);
        let tapped = match &mut self.touch {
            Some(t) if !t.far => {
                let mut all = std::mem::take(&mut t.waiting);
                all.append(&mut t.later);
                all
            }
            _ => Vec::new(),
        };
        // A flick keeps going, unless movement is to be kept down.
        if let Some(Touch {
            scroll: Some((w, _)),
            scrolling: true,
            ..
        }) = &self.touch
        {
            let still = self.inputs.get(REDUCE_MOTION).copied().unwrap_or(0.0) != 0.0;
            let said = self.said(*w);
            if let Some(sc) = match *w {
                Scrolls::Node(i) => self.scrollers[i].as_mut(),
                Scrolls::Screen => self.screen.as_mut(),
            } {
                if still || sc.speed.abs() < 40.0 {
                    sc.speed = 0.0;
                }
            }
            self.outbox.events.push_back(said);
            self.awake = true;
        }
        let swept = self.touch.as_ref().and_then(|t| {
            (t.held.is_none() && !t.scrolling)
                .then(|| swept(Vec2::new(x, y) - t.from))
                .flatten()
                .map(|w| (w, t.under.clone()))
        });
        self.let_go();
        let mut answered = false;
        if let Some((way, under)) = swept {
            for i in under {
                answered |= self.nodes[i].swipe(way, &self.inputs, &mut self.outbox);
            }
            self.dirty = true;
        }
        for i in tapped {
            answered |= self.nodes[i].press(&self.inputs, &mut self.outbox);
            self.dirty = true;
        }
        self.felt(answered);
        self.run_timeline_orders();
        self.outbox.events.len()
    }

    fn let_go(&mut self) {
        let Some(touch) = self.touch.take() else {
            return;
        };
        let Some((i, off)) = touch.held else { return };
        let at = self.in_hand(i, off);
        let n = &mut self.nodes[i];
        n.held = None;
        if let Some(g) = &mut n.grip {
            if touch.stirred {
                n.pos = at;
                if !g.back {
                    n.home = g.nearest(at, n.home);
                }
            }
            g.seen = g.value(n.home, true);
            if let Some(v) = g.input.as_ref().and_then(|id| self.inputs.get_mut(id)) {
                *v = g.seen;
            }
        }
        self.outbox.events.push_back(format!("{}:dropped", n.id));
        self.dirty = true;
    }

    /// Where the pointer has node `i`, in the space it's placed in.
    fn in_hand(&self, i: usize, off: Vec2) -> Vec2 {
        let n = &self.nodes[i];
        let at = self.to_parent(i, self.pointer) + off;
        let at = n.grip.as_ref().map_or(at, |g| g.allow(at, n.home));
        n.area.map_or(at, |a| a.clamp(at))
    }

    /// A board point in the space node `i` is placed in: its parent's, as it was designed.
    /// The other way round is in `write_output`.
    fn to_parent(&self, i: usize, p: Vec2) -> Vec2 {
        let Some(rig) = &self.rigs[i] else {
            let top = match &self.screen {
                Some(sc) if !self.pinned[i] => sc.at(&self.inputs),
                _ => 0.0,
            };
            return p + Vec2::new(0.0, top);
        };
        let inside = self.scrollers[rig.parent]
            .as_ref()
            .map_or(Vec2::ZERO, |sc| sc.shift(&self.inputs));
        let o = &self.out[rig.parent * OUT_STRIDE..];
        let parent = &self.nodes[rig.parent];
        let turn = o[out::ROTATION] - parent.tilt;
        let (sin, cos) = (libm::sinf(turn), libm::cosf(turn));
        let d = p - Vec2::new(o[out::X], o[out::Y]);
        let full = |s: f32| if s.abs() < 1e-3 { 1e-3 } else { s };
        Vec2::new(
            (d.x * cos + d.y * sin) / full(o[out::SCALE_X]),
            (d.y * cos - d.x * sin) / full(o[out::SCALE_Y]),
        ) + parent.origin
            - Vec2::new(o[out::LOOK_X], o[out::LOOK_Y]) * rig.look
            + inside
    }

    /// Keep what is dragged under the finger, and its input up to date.
    fn carry(&mut self) {
        let Some((i, off)) = self.touch.as_ref().and_then(|t| t.held) else {
            return;
        };
        if self.rigs[i].is_some() {
            self.write_output(); // its parent may have moved
        }
        let at = self.in_hand(i, off);
        let n = &mut self.nodes[i];
        n.held = Some(at);
        if let Some(g) = &mut n.grip {
            g.seen = g.value(at, false);
            if let Some(v) = g.input.as_ref().and_then(|id| self.inputs.get_mut(id)) {
                *v = g.seen;
            }
        }
    }

    /// Set the inputs that rules asked for, once their wait is over.
    fn run_sets(&mut self) {
        if self.outbox.sets.is_empty() {
            return;
        }
        for mut s in std::mem::take(&mut self.outbox.sets) {
            if s.left > 0 {
                s.left -= 1;
                self.outbox.sets.push(s);
                continue;
            }
            let from = match &s.change {
                Change::Copy(id) => self.inputs.get(id).copied().unwrap_or(0.0),
                _ => 0.0,
            };
            let Some(v) = self.inputs.get_mut(&s.input) else {
                continue;
            };
            let to = match s.change {
                Change::To(to) => to,
                Change::By(by) => *v + by,
                Change::Flip => (*v == 0.0) as u8 as f64,
                Change::Copy(_) => from,
            };
            if *v != to {
                *v = to;
                self.outbox.events.push_back(format!("{}:changed", s.node));
            }
        }
    }

    /// Set an input by id. Booleans are 0 or 1. Returns false for an unknown id.
    pub fn set_input(&mut self, id: &str, value: f64) -> bool {
        match self.inputs.get_mut(id) {
            Some(v) => {
                if *v != value {
                    *v = value;
                    self.dirty = true;
                    if self.tied && self.steps == 0 {
                        self.settle(); // given before it starts: it starts there
                    }
                }
                true
            }
            None => false,
        }
    }

    pub fn input(&self, id: &str) -> Option<f64> {
        self.inputs.get(id).copied()
    }

    /// Turns the moment's feel into events for the player: `teqli-buzz:<kind>` and `teqli-sound:<kind>`,
    /// as the design has them on. A press that something answered taps, unless a reaction chose another.
    fn felt(&mut self, answered: bool) {
        let Some(kind) = self
            .outbox
            .feel
            .take()
            .or(answered.then_some(FeelKind::Tap))
        else {
            return;
        };
        if self.feel.buzz {
            self.outbox
                .events
                .push_back(format!("{BUZZ}:{}", kind.name()));
        }
        if self.feel.sound {
            self.outbox
                .events
                .push_back(format!("{SOUND}:{}", kind.name()));
        }
    }

    pub fn next_event(&mut self) -> Option<String> {
        self.outbox.events.pop_front()
    }

    /// Play a timeline from its start. Returns false for an unknown id.
    pub fn play(&mut self, timeline: &str) -> bool {
        self.set_playhead(timeline, Some(0.0), true)
    }

    /// Stop a timeline and drop what it was doing.
    pub fn stop(&mut self, timeline: &str) -> bool {
        self.set_playhead(timeline, None, false)
    }

    /// Hold a timeline at a moment, in seconds (scrubbing, still frames).
    pub fn seek(&mut self, timeline: &str, t: f32) -> bool {
        let ok = self.set_playhead(timeline, Some(t.max(0.0)), false);
        self.write_output();
        ok
    }

    fn set_playhead(&mut self, timeline: &str, at: Option<f32>, playing: bool) -> bool {
        let Some(i) = self.doc.timelines.iter().position(|t| t.id == timeline) else {
            return false;
        };
        self.playheads[i] = Playhead { at, playing };
        self.dirty = true;
        true
    }

    fn run_timeline_orders(&mut self) {
        for (id, play) in std::mem::take(&mut self.outbox.timelines) {
            if play {
                self.play(&id);
            } else {
                self.stop(&id);
            }
        }
    }

    /// Advance by `dt` seconds of wall time. Returns whether anything is still
    /// moving; when it returns false the host can stop its frame loop until the
    /// pointer or an input changes.
    pub fn step(&mut self, dt: f32) -> bool {
        let dt = if dt.is_finite() {
            dt.clamp(0.0, 0.25)
        } else {
            0.0
        };
        self.acc += dt;
        let mut n = 0;
        while self.acc >= DT {
            if n == MAX_STEPS_PER_CALL {
                self.acc = 0.0;
                break;
            }
            if self.awake || self.dirty {
                self.substep();
            } else {
                self.steps += 1;
            }
            self.acc -= DT;
            n += 1;
        }
        self.write_output();
        self.awake || self.dirty
    }

    /// Run exactly `n` fixed steps (tests, video export, golden frames).
    pub fn advance_steps(&mut self, n: u32) {
        for _ in 0..n {
            self.substep();
        }
        self.write_output();
    }

    fn time(&self) -> f32 {
        (self.steps % (120 * 60 * 60 * 24)) as f32 * DT
    }

    /// Measure a scrolling finger's speed, and carry on a flick after it lifts.
    fn glide(&mut self) -> bool {
        let held = self
            .touch
            .as_ref()
            .and_then(|t| t.scroll.filter(|_| t.scrolling))
            .map(|(w, _)| w);
        let mut moving = false;
        let inputs = &mut self.inputs;
        let mut each = |w: Scrolls, sc: &mut Scroller| {
            let at = sc.at(inputs);
            if held == Some(w) {
                sc.speed = sc.speed * 0.8 + 0.2 * (at - sc.last) / DT;
                sc.last = at;
                return false;
            }
            if sc.speed == 0.0 {
                return false;
            }
            sc.speed *= 1.0 - FLICK_SLOWS * DT;
            let to = at + sc.speed * DT;
            if !sc.go(inputs, to) || sc.speed.abs() < 8.0 {
                sc.speed = 0.0;
            }
            sc.last = sc.at(inputs);
            true
        };
        for (i, sc) in self.scrollers.iter_mut().enumerate() {
            if let Some(sc) = sc {
                moving |= each(Scrolls::Node(i), sc);
            }
        }
        if let Some(sc) = &mut self.screen {
            moving |= each(Scrolls::Screen, sc);
        }
        moving
    }

    fn substep(&mut self) {
        self.felt(false);
        self.run_sets();
        self.carry();
        let gliding = self.glide();
        let moved = self.pointer.dist(self.last_pointer) > 0.5;
        self.last_pointer = self.pointer;
        self.pointer_still = if moved || !self.present {
            0.0
        } else {
            self.pointer_still + DT
        };
        let t = self.time();
        let ctx = Ctx {
            t,
            step: self.steps,
            pointer: self.pointer,
            present: self.present,
            pointer_still: self.pointer_still,
            inputs: &self.inputs,
            reduce_motion: self.inputs.get(REDUCE_MOTION).copied().unwrap_or(0.0) != 0.0,
        };
        let mut awake = false;
        for n in &mut self.nodes {
            n.step(&ctx, &mut self.outbox);
            awake |= n.step_pose(ctx.reduce_motion);
            for t in &mut n.ties {
                awake |= t.step(ctx.inputs, ctx.reduce_motion);
            }
            awake |= n.awake;
        }
        let reduce_motion = ctx.reduce_motion;
        for (head, def) in self.playheads.iter_mut().zip(&self.doc.timelines) {
            head.advance(def, DT, reduce_motion);
            awake |= head.playing;
        }
        for id in &self.triggers {
            if let Some(v) = self.inputs.get_mut(id) {
                *v = 0.0;
            }
        }
        if self.rigs.iter().flatten().any(|r| r.swing.is_some()) {
            self.write_output();
            for rig in self.rigs.iter_mut().flatten() {
                if let Some(s) = &mut rig.swing {
                    awake |= s.step(reduce_motion);
                }
            }
        }
        // Something still to be set keeps the clock running.
        self.awake = awake || gliding || !self.outbox.sets.is_empty();
        self.dirty = false;
        self.run_timeline_orders();
        self.steps += 1;
    }

    fn write_output(&mut self) {
        for k in 0..self.order.len() {
            let i = self.order[k];
            let at = i * OUT_STRIDE;
            self.nodes[i].write(&self.playheads, &mut self.out[at..at + OUT_STRIDE]);
            if self.rigs[i].is_none() && !self.pinned[i] {
                if let Some(sc) = &self.screen {
                    self.out[at + out::Y] -= sc.at(&self.inputs);
                }
            }
            let inside = self.rigs[i]
                .as_ref()
                .and_then(|r| self.scrollers[r.parent].as_ref())
                .map_or(Vec2::ZERO, |sc| sc.shift(&self.inputs));
            if let Some(rig) = &mut self.rigs[i] {
                // Parents come first in `order`, so this one is already placed.
                let p: [f32; OUT_STRIDE] =
                    std::array::from_fn(|j| self.out[rig.parent * OUT_STRIDE + j]);
                let parent = &self.nodes[rig.parent];
                let turn = p[out::ROTATION] - parent.tilt;
                let (sin, cos) = (libm::sinf(turn), libm::cosf(turn));
                let local = Vec2::new(self.out[at + out::X], self.out[at + out::Y]) - parent.origin
                    + Vec2::new(p[out::LOOK_X], p[out::LOOK_Y]) * rig.look
                    - inside;
                let (x, y) = (local.x * p[out::SCALE_X], local.y * p[out::SCALE_Y]);
                let o = &mut self.out[at..at + OUT_STRIDE];
                o[out::X] = p[out::X] + x * cos - y * sin;
                o[out::Y] = p[out::Y] + x * sin + y * cos;
                o[out::SCALE_X] *= p[out::SCALE_X];
                o[out::SCALE_Y] *= p[out::SCALE_Y];
                o[out::ROTATION] += turn;
                o[out::OPACITY] *= p[out::OPACITY];
                if let Some(s) = &mut rig.swing {
                    let (sin, cos) = (libm::sinf(o[out::ROTATION]), libm::cosf(o[out::ROTATION]));
                    let (hx, hy) = (s.hinge.x * o[out::SCALE_X], s.hinge.y * o[out::SCALE_Y]);
                    let joint = Vec2::new(hx * cos - hy * sin, hx * sin + hy * cos);
                    s.hinge_at = Vec2::new(o[out::X], o[out::Y]) + joint;
                    s.turn = turn;
                    let (sin, cos) = (libm::sinf(s.angle), libm::cosf(s.angle));
                    s.arm = Vec2::new(
                        joint.y * sin - joint.x * cos,
                        -joint.x * sin - joint.y * cos,
                    );
                    o[out::X] = s.hinge_at.x + s.arm.x;
                    o[out::Y] = s.hinge_at.y + s.arm.y;
                    o[out::ROTATION] += s.angle;
                    if s.angle != 0.0 || s.speed != 0.0 {
                        o[out::AWAKE] = 1.0;
                    }
                }
                if rig.blink {
                    o[out::SCALE_Y] *= 1.0 - 0.92 * p[out::BLINK];
                }
                // Parts of parts (a pupil in an eye) see through to the body.
                if !self.nodes[i].on("attention") && !self.nodes[i].on("follow") {
                    o[out::LOOK_X] = p[out::LOOK_X];
                    o[out::LOOK_Y] = p[out::LOOK_Y];
                }
                o[out::AWAKE] = o[out::AWAKE].max(p[out::AWAKE]);
            }
            let here = Vec2::new(self.out[at + out::X], self.out[at + out::Y]);
            self.nodes[i].drawn_at = here;
        }
    }

    /// `OUT_STRIDE` floats per node, in document order (see [`out`]).
    pub fn output(&self) -> &[f32] {
        &self.out
    }
}
