# `.teq` v0

The first public version of the `.teq` format, still changing. Licence: [CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/).

- **Schema:** [teq-v0.schema.json](teq-v0.schema.json) (JSON Schema 2020-12)
- **Examples:** [../examples/](../examples/)
- **Full format plan:** [../docs/05-teq-format.md](../docs/05-teq-format.md)

## What v0 is

v0 is one JSON file (`*.teq.json`): one board (or several, see [Projects](#projects)), a flat list of nodes (back to front), timelines, the app's
inputs, and embedded images and fonts. The zip container is still to come.

```json
{
  "format": "teq",
  "formatVersion": "0.0.5",
  "board": { "id": "b_modal", "type": "app", "width": 800, "height": 560 },
  "inputs": [ { "id": "confirmed", "type": "boolean", "default": false } ],
  "nodes": [
    {
      "id": "n_delete", "type": "rect",
      "look": { "x": 560, "y": 420, "width": 120, "height": 44, "fill": "#E5484D", "text": "Delete" },
      "behavior": {
        "personality": { "preset": "shy" },
        "behaviors": [ { "type": "avoid", "radius": 70 }, { "type": "squash" } ],
        "bounds": { "x": 156, "y": 280, "width": 488, "height": 174 },
        "rules": [
          { "when": { "input": "confirmed", "is": true }, "then": [ { "disable": "avoid" }, { "state": "ready" } ] },
          { "when": { "press": true }, "if": [ { "state": "ready" } ], "then": [ { "emit": "delete" } ] }
        ]
      }
    }
  ]
}
```

## Coordinates

Board pixels, origin top-left, y down. A node's `look.x` / `look.y` is its **centre** (its home: where it rests).

## Attached parts

`"rig": {"parent": "n_body"}` joins a node to another: it keeps its place on the parent while the parent
moves, turns and squashes. Two extras make faces: `look` (pixels it shifts toward whatever the parent looks
at, for pupils) and `blink: true` (closes when the parent blinks, for eyes). Parts can have parts.

`sway` (0 to 1) lets a part swing from a hinge, for ears, tails and earrings. It lags when the parent moves,
overshoots and settles. The hinge is the point of the part nearest its parent, or `hinge: [x, y]` across its own
box, where `[0, 1]` is the middle of its bottom edge. Swinging parts hung from each other make a tail.

## Groups, frames, layout and components

A `group` draws nothing and a `frame` draws like a `rect`. Their contents are ordinary nodes whose
`rig.parent` is the group or frame. `clip: true` hides what its parts draw outside its shape.

Auto-layout (`layout`), resizing rules (`pin`) and components (`component`, `instance`) are worked out by the
editor, which writes the result into plain nodes. Players ignore those four fields.

## Drawing

- `path` is an outline in pixels around the node's centre, with absolute `M`, `L`, `C` and `Z` only.
- `gradient` is drawn instead of `fill`.
- `image` names an entry in the document's `assets`; `font` names one in `fonts` or an installed font.
- `lines`, when present, is the text already broken into lines, so every player breaks it in the same place.
- A `teqon` carries its own drawing in `icon`. Its two colours are `fill` and `stroke`.

## Timelines

A `timeline` has a `duration` in seconds and may `loop` or `autoplay`. Nodes hold `tracks`: keys for one
property on one timeline. `x`, `y` and `rotation` are **added** to where the node is, `scale` and `opacity`
**multiply**, and colours replace, so keyframes and personality can work on a node together. A timeline does
nothing until it first plays, and holds its last frame when it ends.

## States

Rules move a node between named states; it starts in `idle`. `states` gives a look to any of them, and the
node eases to that look when it enters the state (`duration`, `ease`).

## Behaviors

| Type | What it does | Settings |
|---|---|---|
| `idle` | Drifts on smooth noise, blinks, fidgets if playful; wanders more when bored | `wander` (px), `blink` |
| `attention` | Notices the pointer within a radius, looks at it, leans toward it (or away if shy). Loses interest if the pointer sits still | `radius` |
| `follow` | Moves toward the pointer, keeping a gap | `gap` |
| `avoid` | Keeps away from the pointer, stays inside `bounds`, comes back once it leaves | `radius` |
| `breathe` | Slowly swells and settles while at rest, faster with more energy; stops while moving or hiding. Keeps the node awake, so the app draws every frame | `amount` |
| `squash` | Squash and stretch from speed and from hitting the bounds | `amount` |

Every behavior has an `id` (defaults to its type) and `enabled` (default `true`).

## Personality

Five sliders, 0–1: **energy, curiosity, shyness, playfulness, calm**. A `preset` sets all five; sliders
written next to it override single values. Presets: `shy`, `curious`, `playful`, `stubborn`, `sleepy`,
`proud`, `nervous`. The mapping from sliders to physics is in
[`core/src/personality.rs`](../core/src/personality.rs).

## Moods

`moods` in the behavior block gives `excited`, `bored` and `tired` a strength from 0 (never) to 1. Each has a level from 0 to 1.
Attention and presses raise excitement, time alone raises boredom once excitement has faded, and excitement above about a third
raises tiredness, which wears off at rest. While they last they shift the personality; the numbers are in
[`core/src/mood.rs`](../core/src/mood.rs). For rules, a mood starts at 0.6 and ends at 0.35. The file keeps no levels: every play
starts calm. With `reduceMotion` moods still rise and fall, but nothing moves by itself.

## Rules

`when` + optional `if` (all must hold) → `then` actions.

- `when` on an **input** (`{"input": "confirmed", "is": true}`) or a **state** (`{"state": "ready"}`):
  actions apply for as long as it holds. When it stops holding, behaviors and state go back to how they were.
  `emit` and `impulse` fire once, when it starts holding.
- `when` on **hover** (`{"hover": true}`): applies while the pointer is over the node.
- `when` on a **mood** (`{"mood": "bored"}`): applies while the node is in it.
- `when` on **press** (`{"press": true}`): actions run once per press on the node. Which rules run is decided before any of them
  acts, so two rules can make a toggle.
- Actions: `enable`, `disable` (a behavior id), `state`, `emit` (an event name sent to the app as
  `nodeId:name`), `impulse` (`[vx, vy]` px/s), `pop` (a quick squash that springs back; 1 is a firm press),
  `play` and `stop` (a timeline id).

## Inputs

`boolean`, `number`, `trigger` (true for one step). Every scene also has the built-in boolean
`reduceMotion`: when it is on, nothing moves, nodes jump straight to their targets, and avoid and follow
switch off.

## Projects

A file can hold a whole project. The document itself is then the screen the app opens on, so a runtime that shows
one screen shows that one and needs to know nothing about the rest. Two more fields sit beside it:

- `screens`: every other screen. Each has its own `board`, `nodes`, `inputs` and `timelines`. `assets`, `fonts`, `tokens`,
  `inks` and `name` are shared, and stay on the document.
- `pages`: `{ "id", "name", "screens" }`, in order. `screens` lists board ids, the document's own included. A screen that no
  page lists belongs to the first page.

A board can also have a `name`, its place on the page (`x`, `y`), and `scroll`: how much of its height shows at once when it is
taller than the phone.

A node's `link` says what pressing it does: `{ "to": "<board id>" }` opens a screen, `{ "back": true }` returns to the one before.
`how` is `slide` (the default), `rise`, `fade`, `grow` or `none`, `time` is in seconds (default 0.3), and going back plays it
in reverse unless `reverse` is `false`. The web player follows links. Other runtimes ignore them.

## Determinism

The simulation runs at a fixed 120 steps per second with seeded noise (seeded from node ids). Same file +
same inputs + same steps = the same numbers, bit for bit.

## Versioning

`formatVersion` has three numbers. A runtime opens:

- every older file;
- a newer file with the same first two numbers (before 1.0), or the same first number (from 1.0 on). It plays the parts it
  knows and leaves out any behavior, reaction or track it doesn't. A reaction with a condition it doesn't know never runs.

It refuses anything else and says which version it reads. Unknown fields are always ignored. An unknown behavior or reaction
in a file that isn't newer than the runtime is a mistake, and is reported.

### The promise for 1.x

Before 1.0 the format may change in any release. From 1.0 until 2.0:

1. A file saved by any 1.x version opens in every later 1.x version.
2. It looks the same and behaves the same. Spring and timing numbers are part of the format: a change to how something
   moves gets a new field, and files without that field move as before. Fixes for crashes and plainly wrong drawing are the
   exception, and are listed in the release notes.
3. Fields are never removed and never change their meaning.
4. A newer 1.x file opens in an older 1.x player, without what that player doesn't know.

`compat/` holds files saved by earlier versions, kept exactly as they were. The core's tests open each of them.
