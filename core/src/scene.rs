//! The live simulation: a loaded document, stepped at a fixed rate.
//!
//! States and behaviors change *targets*; springs handle the in-between.
//! Every step is exactly `DT` long and all randomness is seeded from node ids,
//! so the same file + the same inputs + the same steps give the same frames.

use std::collections::{HashMap, VecDeque};

use crate::doc::{
    Action, Behavior, BehaviorKind, Bounds, Condition, Document, InputKind, LoadError, Moods, Rule,
};
use crate::mood::Mood;
use crate::motion::{Curve, Playhead, Pose, StateLook};
use crate::noise::{noise1, seed_from, Rng};
use crate::personality::{Personality, Tuning};

/// Simulation step: 120 per second.
pub const DT: f32 = 1.0 / 120.0;
/// At most this many steps per `step()` call (0.1 s); a longer stall is dropped
/// instead of fast-forwarded.
const MAX_STEPS_PER_CALL: u32 = 12;

/// Floats per node in [`Scene::output`].
pub const OUT_STRIDE: usize = 23;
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
}

/// The built-in input every scene has.
pub const REDUCE_MOTION: &str = "reduceMotion";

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
}

#[derive(Debug, Clone)]
struct Slot {
    id: String,
    kind: BehaviorKind,
    base_enabled: bool,
    enabled: bool,
}

/// What rules send out of a node: events for the app, timelines to play or stop.
#[derive(Debug, Default)]
struct Outbox {
    events: VecDeque<String>,
    timelines: Vec<(String, bool)>,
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
    home: Vec2,
    half: Vec2,
    area: Option<Area>,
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
                    _ => false,
                }
            }
            Condition::State { state } => &self.state == state,
            Condition::Hover { hover } => hovered == *hover,
            Condition::Mood { mood } => self.mood.holds(*mood),
            Condition::Press { .. } => false,
        }
    }

    fn apply(
        &mut self,
        a: &Action,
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
            if matches!(rule.when, Condition::Press { .. }) {
                continue;
            }
            let now = self.holds(&rule.when, inputs, hovered)
                && rule.only_if.iter().all(|c| self.holds(c, inputs, hovered));
            let edge = now && !self.rule_held[i];
            self.rule_held[i] = now;
            if now {
                for a in &rule.then {
                    self.apply(a, edge, &mut level_state, outbox);
                }
            }
        }
        self.rules = rules;
        self.state = level_state.unwrap_or_else(|| self.press_state.clone());
    }

    /// Rules whose `when` is a press on this node.
    fn press(&mut self, inputs: &HashMap<String, f64>, outbox: &mut Outbox) {
        let rules = std::mem::take(&mut self.rules);
        // Decide which rules run before any of them acts, so "on, then off" and
        // "off, then on" can't both answer the same press.
        let run: Vec<&Rule> = rules
            .iter()
            .filter(|r| {
                matches!(r.when, Condition::Press { press: true })
                    && r.only_if.iter().all(|c| self.holds(c, inputs, true))
            })
            .collect();
        for rule in run {
            let mut st = None;
            for a in &rule.then {
                self.apply(a, true, &mut st, outbox);
            }
            if let Some(s) = st {
                self.press_state = s.clone();
                self.state = s;
            }
        }
        self.rules = rules;
        self.awake = true;
        if let Some(can) = &self.moods {
            self.mood.press(can);
        }
    }

    fn set_personality(&mut self, p: Personality, t: f32) {
        self.personality = p;
        let was = self.tuning.idle_speed;
        self.tuning = p.tuning();
        self.drift += t * (was - self.tuning.idle_speed);
    }

    /// Move toward the look of the current state. Returns whether it's still changing.
    fn step_pose(&mut self, reduce_motion: bool) -> bool {
        if self.pose_state != self.state {
            self.pose_from = self.state_pose();
            self.pose_k = 0.0;
            self.pose_state = self.state.clone();
            self.pose_to = match self.look_of_state() {
                Some(s) => Pose::for_state(&self.design, s),
                None => self.design,
            };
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

    fn step(&mut self, ctx: &Ctx, outbox: &mut Outbox) {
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

        // Position spring (semi-implicit Euler: stable at this step size).
        // Dodging uses a much snappier spring than settling: it has to beat a hand.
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
    steps: u64,
    acc: f32,
    outbox: Outbox,
    playheads: Vec<Playhead>,
    out: Vec<f32>,
    awake: bool,
    dirty: bool,
}

impl Scene {
    pub fn from_json(text: &str) -> Result<Scene, LoadError> {
        Scene::new(Document::from_json(text)?)
    }

    pub fn new(doc: Document) -> Result<Scene, LoadError> {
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
            let area = b.bounds.as_ref().map(|bounds| {
                let (x, y, w, h) = match bounds {
                    Bounds::Named(s) if s == "board" => {
                        (0.0, 0.0, doc.board.width, doc.board.height)
                    }
                    Bounds::Named(s) => {
                        return Err(LoadError::Invalid(format!(
                            "node \"{}\": unknown bounds \"{s}\"",
                            n.id
                        )))
                    }
                    Bounds::Rect {
                        x,
                        y,
                        width,
                        height,
                    } => (*x, *y, *width, *height),
                };
                let (cx, cy) = (x + w * 0.5, y + h * 0.5);
                let (ix, iy) = ((w * 0.5 - half.x).max(0.0), (h * 0.5 - half.y).max(0.0));
                Ok(Area {
                    min: Vec2::new(cx - ix, cy - iy),
                    max: Vec2::new(cx + ix, cy + iy),
                })
            });
            let area = match area {
                Some(r) => Some(r?),
                None => None,
            };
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
                half,
                area,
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
        let playheads = doc
            .timelines
            .iter()
            .map(|t| Playhead {
                at: t.autoplay.then_some(0.0),
                playing: t.autoplay,
            })
            .collect();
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
            steps: 0,
            acc: 0.0,
            outbox: Outbox::default(),
            playheads,
            out,
            awake: true,
            dirty: true,
        };
        s.write_output();
        Ok(s)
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
    /// false when it leaves the board or the finger lifts.
    pub fn set_pointer(&mut self, x: f32, y: f32, present: bool) {
        let p = Vec2::new(x, y);
        if p != self.pointer || present != self.present {
            self.dirty = true;
        }
        self.pointer = p;
        self.present = present;
    }

    /// A press (click or touch-down). Runs the `press` rules of every node
    /// under the point, topmost first. Returns how many events are now waiting.
    pub fn pointer_down(&mut self, x: f32, y: f32) -> usize {
        self.set_pointer(x, y, true);
        let p = Vec2::new(x, y);
        let Scene {
            nodes,
            inputs,
            outbox,
            ..
        } = self;
        for n in nodes.iter_mut().rev() {
            if n.contains(p) {
                n.press(inputs, outbox);
            }
            n.startle(p);
        }
        self.dirty = true;
        self.run_timeline_orders();
        self.outbox.events.len()
    }

    /// Set an input by id. Booleans are 0 or 1. Returns false for an unknown id.
    pub fn set_input(&mut self, id: &str, value: f64) -> bool {
        match self.inputs.get_mut(id) {
            Some(v) => {
                if *v != value {
                    *v = value;
                    self.dirty = true;
                }
                true
            }
            None => false,
        }
    }

    pub fn input(&self, id: &str) -> Option<f64> {
        self.inputs.get(id).copied()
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

    fn substep(&mut self) {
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
        self.awake = awake;
        self.dirty = false;
        self.run_timeline_orders();
        self.steps += 1;
    }

    fn write_output(&mut self) {
        for k in 0..self.order.len() {
            let i = self.order[k];
            let at = i * OUT_STRIDE;
            self.nodes[i].write(&self.playheads, &mut self.out[at..at + OUT_STRIDE]);
            if let Some(rig) = &mut self.rigs[i] {
                // Parents come first in `order`, so this one is already placed.
                let p: [f32; OUT_STRIDE] =
                    std::array::from_fn(|j| self.out[rig.parent * OUT_STRIDE + j]);
                let parent = &self.nodes[rig.parent];
                let turn = p[out::ROTATION] - parent.tilt;
                let (sin, cos) = (libm::sinf(turn), libm::cosf(turn));
                let local = Vec2::new(self.out[at + out::X], self.out[at + out::Y]) - parent.home
                    + Vec2::new(p[out::LOOK_X], p[out::LOOK_Y]) * rig.look;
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
