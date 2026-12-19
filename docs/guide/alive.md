# Bringing it to life

Select a layer and open the **Behave** tab.

## Start with one click

| Choice | What you get |
| --- | --- |
| Bouncy button | Breathes, and squashes when pressed |
| Curious character | Watches and follows the pointer |
| Shy | Runs away from the pointer |
| Just breathing | Quietly alive, stays put |

**Add eyes** attaches two eyes that look where the character looks, and blink.

## Personality

Five sliders change how everything else feels. Start from a preset, then adjust.

- **Energy**: how fast and how far it moves
- **Curiosity**: how soon it notices you, and how long it stays interested
- **Shyness**: how much room it wants
- **Playfulness**: how much it bounces, squashes and fidgets
- **Calm**: how quickly it settles

## Behaviors

| Behavior | What it does |
| --- | --- |
| Idle | Drifts a little, and blinks |
| Breathe | Slowly swells and settles while at rest |
| Attention | Notices the pointer and leans toward it, or away if it's shy |
| Follow | Moves toward the pointer and keeps a gap |
| Avoid | Keeps away from the pointer |
| Squash | Stretches with speed, and squashes when it lands or hits an edge |

**Stays** sets where it may go: anywhere, on the board, or in an area you give.

## Parts that swing

In the **Design** tab, **Attached to** joins a layer to another, so it moves and squashes with it. Give it some
**Swing** and it lags behind, overshoots and settles, like an ear or an earring. **Joined at** sets the side it hangs from.

Attach one swinging part to the next for a tail or an antenna. See the [cat](../examples/#cat).

## Reactions

A reaction says: *when this happens, if these hold, then do that.*

- **When:** it's pressed, the pointer is over it, it's in a state or a mood, or an app input has a value.
- **Then:** go to a state, play or stop a timeline, pop, push, turn a behavior on or off, or tell the app.

Reactions to an input, a state, a mood or the pointer last as long as the reason does. When it ends, the layer goes back to how it
was. A press happens once.

## Moods

Moods rise and fall with what happens, and change how the layer moves while they last, so it seems to remember.

| Mood | What brings it on | What it does |
| --- | --- | --- |
| Excited | Attention, and being pressed | Faster, bouncier, bolder |
| Bored | Half a minute alone | Slower and calmer, but quick to notice someone |
| Tired | A lot of excitement | Slow and heavy, until it has rested |

Each slider sets how strongly that mood can take hold. A reaction can wait for one: *when it gets bored, go to the state
"asleep"*. See the [moody mascot](../examples/#moody).

## App inputs

Inputs are how an app talks to a design: **on/off**, a **number**, or a **trigger** that is on for a moment. Change them
while playing to see what happens.

The [shy Delete button](../examples/#shy-delete) uses all of this. It avoids the pointer until the app turns `confirmed`
on, then it holds still, and tells the app `delete` when pressed.

## Reduced motion

Some people ask their device for less motion, and players follow that by themselves. Nothing drifts or runs away, and
layers go straight to where they should be. Reactions still work, so no button becomes impossible to press.
