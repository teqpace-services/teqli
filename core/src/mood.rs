//! Moods: three values that rise and fall with what happens, and nudge the personality.

use crate::doc::{MoodName, Moods};
use crate::personality::Personality;

#[derive(Debug, Clone, Copy, Default, PartialEq)]
pub struct Mood {
    pub excited: f32,
    pub bored: f32,
    pub tired: f32,
    /// Which of them hold for rules. They come on later than they go off, so a rule can't flicker.
    held: [bool; 3],
}

impl Mood {
    /// One step of `dt` seconds. `noticed`: someone is near and moving. Returns whether anything can still change.
    pub fn step(&mut self, can: &Moods, noticed: bool, dt: f32) -> bool {
        let was = *self;
        if noticed {
            self.excited += (1.0 - self.excited) * 0.22 * dt;
            self.bored -= self.bored * 1.8 * dt;
        } else {
            self.excited -= self.excited * 0.16 * dt;
            // Only once the excitement has worn off.
            self.bored += (1.0 - self.excited) * dt / 30.0;
        }
        self.tired += if self.excited > 0.35 {
            self.excited * dt / 28.0
        } else {
            -dt / 45.0
        };
        self.excited = limit(self.excited, was.excited, can.excited);
        self.bored = limit(self.bored, was.bored, can.bored);
        self.tired = limit(self.tired, was.tired, can.tired);
        for (held, v) in self
            .held
            .iter_mut()
            .zip([self.excited, self.bored, self.tired])
        {
            *held = v > if *held { 0.35 } else { 0.6 };
        }
        *self != was
    }

    pub fn press(&mut self, can: &Moods) {
        self.excited = limit(self.excited + 0.3, self.excited, can.excited);
        self.bored = 0.0;
    }

    pub fn holds(&self, name: MoodName) -> bool {
        self.held[match name {
            MoodName::Excited => 0,
            MoodName::Bored => 1,
            MoodName::Tired => 2,
        }]
    }

    /// The personality as it is in this mood.
    pub fn colour(&self, p: Personality, can: &Moods) -> Personality {
        let (e, b, t) = (
            self.excited * can.excited.clamp(0.0, 1.0),
            self.bored * can.bored.clamp(0.0, 1.0),
            self.tired * can.tired.clamp(0.0, 1.0),
        );
        Personality {
            energy: p.energy + 0.4 * e - 0.35 * b - 0.65 * t,
            curiosity: p.curiosity + 0.1 * e + 0.2 * b - 0.4 * t,
            shyness: p.shyness - 0.2 * e,
            playfulness: p.playfulness + 0.4 * e - 0.1 * b - 0.4 * t,
            calm: p.calm - 0.3 * e + 0.25 * b + 0.4 * t,
        }
        .clamped()
    }
}

/// A mood with no strength never starts. The last of a fading one is dropped, so a scene can go still.
fn limit(v: f32, was: f32, strength: f32) -> f32 {
    if strength > 0.0 && (v > 0.002 || v > was) {
        v.min(1.0)
    } else {
        0.0
    }
}
