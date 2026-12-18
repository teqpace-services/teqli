//! Personality: five 0–1 sliders, mapped to every behavior setting at once.

use crate::doc::PersonalityDef;

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Personality {
    pub energy: f32,
    pub curiosity: f32,
    pub shyness: f32,
    pub playfulness: f32,
    pub calm: f32,
}

pub const PRESETS: &[(&str, Personality)] = &[
    ("shy", Personality::new(0.45, 0.6, 0.9, 0.3, 0.5)),
    ("curious", Personality::new(0.6, 0.9, 0.15, 0.5, 0.5)),
    ("playful", Personality::new(0.8, 0.7, 0.1, 0.95, 0.25)),
    ("stubborn", Personality::new(0.3, 0.2, 0.3, 0.1, 0.9)),
    ("sleepy", Personality::new(0.1, 0.3, 0.3, 0.2, 0.95)),
    ("proud", Personality::new(0.5, 0.4, 0.0, 0.2, 0.8)),
    ("nervous", Personality::new(0.9, 0.6, 0.8, 0.6, 0.1)),
];

impl Default for Personality {
    fn default() -> Self {
        Personality::new(0.5, 0.5, 0.3, 0.4, 0.5)
    }
}

impl Personality {
    pub const fn new(
        energy: f32,
        curiosity: f32,
        shyness: f32,
        playfulness: f32,
        calm: f32,
    ) -> Self {
        Personality {
            energy,
            curiosity,
            shyness,
            playfulness,
            calm,
        }
    }

    pub fn preset(name: &str) -> Option<Personality> {
        PRESETS
            .iter()
            .find(|(n, _)| n.eq_ignore_ascii_case(name))
            .map(|(_, p)| *p)
    }

    /// The preset (or the default), with any sliders the file sets on top.
    pub fn from_def(def: &PersonalityDef) -> Result<Personality, String> {
        let mut p = match &def.preset {
            Some(name) => Personality::preset(name)
                .ok_or_else(|| format!("unknown personality preset \"{name}\""))?,
            None => Personality::default(),
        };
        if let Some(v) = def.energy {
            p.energy = v;
        }
        if let Some(v) = def.curiosity {
            p.curiosity = v;
        }
        if let Some(v) = def.shyness {
            p.shyness = v;
        }
        if let Some(v) = def.playfulness {
            p.playfulness = v;
        }
        if let Some(v) = def.calm {
            p.calm = v;
        }
        Ok(p.clamped())
    }

    pub fn clamped(self) -> Personality {
        let c = |v: f32| if v.is_nan() { 0.5 } else { v.clamp(0.0, 1.0) };
        Personality::new(
            c(self.energy),
            c(self.curiosity),
            c(self.shyness),
            c(self.playfulness),
            c(self.calm),
        )
    }

    /// Turn the sliders into the numbers the simulation uses.
    pub fn tuning(&self) -> Tuning {
        let Personality {
            energy,
            curiosity,
            shyness,
            playfulness,
            calm,
        } = *self;
        let stiffness = lerp(35.0, 260.0, energy);
        // Damping ratio: calm settles cleanly, playful overshoots.
        let zeta = lerp(0.32, 1.0, calm) * lerp(1.0, 0.62, playfulness);
        let squash_stiffness = lerp(180.0, 520.0, energy);
        let squash_zeta = lerp(0.6, 0.12, playfulness);
        Tuning {
            stiffness,
            damping: 2.0 * zeta * libm::sqrtf(stiffness),
            idle_amp: lerp(1.5, 10.0, energy) * lerp(1.0, 0.45, calm),
            idle_speed: lerp(0.12, 0.85, energy),
            attention_radius: lerp(110.0, 420.0, curiosity),
            patience: lerp(1.2, 7.0, curiosity),
            approach: curiosity * (1.0 - shyness) - 0.8 * shyness,
            reaction_delay: lerp(0.015, 0.12, shyness) * lerp(1.0, 0.5, energy),
            avoid_scale: lerp(0.8, 1.45, shyness),
            peek_delay: lerp(0.1, 0.9, shyness),
            gap_scale: 1.0 + 1.6 * shyness,
            squash_stiffness,
            squash_damping: 2.0 * squash_zeta * libm::sqrtf(squash_stiffness),
            restitution: lerp(0.1, 0.55, playfulness),
            fidget_rate: playfulness * playfulness * 0.5 * lerp(1.0, 0.3, calm),
            blink_gap: lerp(5.5, 2.2, energy),
            breath_rate: lerp(0.16, 0.6, energy) * lerp(1.15, 0.85, calm),
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Tuning {
    /// Position spring stiffness (per unit mass).
    pub stiffness: f32,
    pub damping: f32,
    /// Idle drift in pixels, and how fast it drifts.
    pub idle_amp: f32,
    pub idle_speed: f32,
    /// How far away the pointer gets noticed.
    pub attention_radius: f32,
    /// Seconds the pointer can sit still before the node gets bored.
    pub patience: f32,
    /// Positive leans toward the pointer, negative leans away.
    pub approach: f32,
    /// Time constant of how fast the node notices pointer movement.
    pub reaction_delay: f32,
    pub avoid_scale: f32,
    /// Seconds after the pointer leaves before an avoider comes back.
    pub peek_delay: f32,
    pub gap_scale: f32,
    pub squash_stiffness: f32,
    pub squash_damping: f32,
    pub restitution: f32,
    /// Random fidgets per second.
    pub fidget_rate: f32,
    /// Average seconds between blinks.
    pub blink_gap: f32,
    /// Breaths per second at rest.
    pub breath_rate: f32,
}

pub(crate) fn lerp(a: f32, b: f32, t: f32) -> f32 {
    a + (b - a) * t
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn presets_resolve_and_sliders_override() {
        let def = PersonalityDef {
            preset: Some("Shy".into()),
            energy: Some(2.0),
            ..Default::default()
        };
        let p = Personality::from_def(&def).unwrap();
        assert_eq!(p.shyness, 0.9);
        assert_eq!(p.energy, 1.0, "out-of-range sliders are clamped");
        assert!(Personality::from_def(&PersonalityDef {
            preset: Some("grumpy".into()),
            ..Default::default()
        })
        .is_err());
    }

    #[test]
    fn shy_leans_away_and_curious_leans_in() {
        assert!(Personality::preset("shy").unwrap().tuning().approach < 0.0);
        assert!(Personality::preset("curious").unwrap().tuning().approach > 0.0);
    }

    #[test]
    fn calm_damps_more_than_playful() {
        let calm = Personality::preset("stubborn").unwrap().tuning();
        let playful = Personality::preset("playful").unwrap().tuning();
        let ratio = |t: Tuning| t.damping / (2.0 * t.stiffness.sqrt());
        assert!(ratio(calm) > ratio(playful));
    }
}
