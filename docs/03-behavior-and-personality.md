# 03 · Behavior and personality: the "alive" system

This is Teqli's heart. Rive and Lottie play motion someone animated by hand. Teqli simulates it: designers give elements a rig, behaviors and a personality, and the runtime works out the motion live on the device. States change *goals*; physics handles the in-between.

## Layers of the system

1. **Rig.** How parts connect.
   - Parent-child bones
   - Spring links between parts (stiffness, damping, mass)
   - Constraints: look-at, follow, distance, angle limits, stay-inside-bounds
   - Soft-body points for squash, stretch and jiggle
2. **Behaviors.** Reusable rules that drive the rig.
   - *Spring* — move toward a target
   - *Follow-through* — child parts lag and overshoot
   - *Idle* — breathing, blinking, drifting from smooth noise
   - *Attention* — notices the pointer or finger within a radius; looks, leans toward or shies away
   - *React* — responds to press, hover, scroll speed, or a data change with an impulse
   - *Avoid* — keeps a distance from the pointer/finger (powers the shy Delete button)
   - *Gravity / drop* (P2), *magnet / attract* (P2), *flock* (P4)
3. **Personality.** A few 0–1 sliders mapped to behavior settings, so one change re-tunes everything.

| Slider | Changes |
|---|---|
| Energy | Spring stiffness, idle speed |
| Curiosity | Attention radius, how long it keeps looking |
| Shyness | Leans away instead of toward; slower to react |
| Playfulness | Overshoot, jiggle, random fidgets |
| Calm | Damping, less noise |

   Presets bundle these: **Shy, Curious, Playful, Stubborn, Sleepy, Proud, Nervous.**

4. **States.** A simple state graph (idle → loading → success → error). Entering a state changes targets, behavior settings, or plays a timeline clip.
5. **Inputs.** Named values the app sets at runtime: boolean, number, trigger, colour, text. Plus built-in signals: pointer, touch, scroll, tilt, time, reduce-motion, light/dark mode.
6. **Moods (Phase 4).** Values that rise and fall over time (bored, excited, tired) and nudge the personality, so elements seem to remember.

## Triggers and responses ("When ___ then ___")

The Behave panel has a plain-language builder for non-coders.

**Triggers:** tap/press, release, hover enter/leave, long press, drag, pointer comes near, scroll (speed/direction), input changes, text equals/contains, timer, enters viewport, state entered.

**Responses:** go to state, play/stop timeline clip, apply impulse, set target, change personality, avoid/follow pointer, enable/disable a behavior, set an input, emit an event to the app.

**Conditions:** only if input X is true/false, only in state Y, only once.

Example, shy Delete button:
- When pointer comes near (radius 80) → avoid pointer, stay inside modal
- When input `confirmed` becomes true → disable avoid, go to state `ready`
- When pressed in state `ready` → emit event `delete`

## Timeline and physics together

- A timeline clip can drive a property directly (classic keyframes), or set a *target* that springs chase (physics smooths it).
- Designers choose per track: **Exact** (follow keyframes exactly) or **Alive** (springs follow the keyframes and react to disturbance).

## Determinism

Fixed timestep simulation, seeded noise. Same file + same inputs + same steps = same frames on every platform. Needed for golden-frame tests, video export and print frames.

## Performance rules

- Elements go to sleep when settled; zero CPU when nothing moves
- Fixed per-frame budget; degrade gracefully (fewer soft-body points) on low-end devices
- Benchmark on a low-end Android phone from week 1

## Accessibility

- Reduce-motion on → behaviors switch to calm, instant state changes; avoid behaviors become disabled controls
- Nothing essential should depend on motion; designers get a warning if a control only works through motion
