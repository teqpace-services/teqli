//! Seeded randomness and smooth noise. Integer hashing only, so every platform
//! gets the same numbers.

/// FNV-1a: a stable seed from a node id.
pub fn seed_from(s: &str) -> u32 {
    let mut h: u32 = 0x811c_9dc5;
    for b in s.bytes() {
        h ^= b as u32;
        h = h.wrapping_mul(0x0100_0193);
    }
    if h == 0 {
        1
    } else {
        h
    }
}

fn hash(mut x: u32) -> u32 {
    x ^= x >> 16;
    x = x.wrapping_mul(0x7feb_352d);
    x ^= x >> 15;
    x = x.wrapping_mul(0x846c_a68b);
    x ^= x >> 16;
    x
}

/// Smooth 1-D value noise in -1..1.
pub fn noise1(seed: u32, t: f32) -> f32 {
    let i = libm::floorf(t);
    let f = t - i;
    let i = i as i32 as u32;
    let a = hash(seed ^ hash(i)) as f32 / u32::MAX as f32;
    let b = hash(seed ^ hash(i.wrapping_add(1))) as f32 / u32::MAX as f32;
    let s = f * f * (3.0 - 2.0 * f);
    (a + (b - a) * s) * 2.0 - 1.0
}

/// Small deterministic random number generator (xorshift32).
#[derive(Debug, Clone)]
pub struct Rng(u32);

impl Rng {
    pub fn new(seed: u32) -> Self {
        Rng(if seed == 0 { 0x9e37_79b9 } else { seed })
    }

    pub fn next_u32(&mut self) -> u32 {
        let mut x = self.0;
        x ^= x << 13;
        x ^= x >> 17;
        x ^= x << 5;
        self.0 = x;
        x
    }

    /// Uniform in 0..1.
    pub fn next_f32(&mut self) -> f32 {
        (self.next_u32() >> 8) as f32 / (1u32 << 24) as f32
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn noise_is_smooth_and_bounded() {
        let mut prev = noise1(7, 0.0);
        for i in 1..2000 {
            let v = noise1(7, i as f32 * 0.01);
            assert!((-1.0..=1.0).contains(&v));
            assert!((v - prev).abs() < 0.05, "jump at {i}");
            prev = v;
        }
    }

    #[test]
    fn seeds_are_stable() {
        assert_eq!(seed_from("n_blob"), seed_from("n_blob"));
        assert_ne!(seed_from("a"), seed_from("b"));
    }
}
