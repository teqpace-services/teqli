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
  "formatVersion": "0.0.8",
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

Auto-layout (`layout`), the lines on a board to arrange things by (`guides` and `grid`), resizing rules (`pin`) and components (`component`, `instance`) are worked out by the
editor, which writes the result into plain nodes. Players ignore those fields.

## Drawing

- `path` is an outline in pixels around the node's centre, with absolute `M`, `L`, `C` and `Z` only.
- `gradient` is drawn instead of `fill`.
- `image` names an entry in the document's `assets`; `font` names one in `fonts` or an installed font.
- `lines`, when present, is the text already broken into lines, so every player breaks it in the same place.
- A `teqon` carries its own drawing in `icon`. Its two colours are `fill` and `stroke`.
- `backBlur` (0.0.7) blurs what is drawn behind the node, inside its shape, like frosted glass. It is a Gaussian's standard
  deviation in pixels. Give the node a see-through `fill` so the blur shows through.

From 0.0.8, a node can have more than one of these. Older players draw the first of each.

- `corners` is each corner's own radius, clockwise from the top left, instead of `cornerRadius`. Corners that don't fit shrink
  together, as in CSS.
- `fills` are drawn over the first fill, in order. Each has a `color` or a `gradient`, and may have an `opacity`.
- `strokeAlign` puts the outline `inside` or `outside` the edge. Without it, half of it is on each side. `strokes` are drawn over the
  first outline, in order, each with a `color`, a `width` and its own `align`.
- `shadows` are more shadows, each like `shadow`. `spread` grows the shape before it is softened, and `inner: true` makes the shadow fall
  inside the shape.
- `pieces` are the `lines` again, each cut into pieces that say what is different about them: `fontWeight`, `textColor`, `font`,
  `fontSize`, `underline` or `strike`. `x` says how far from the line's start a piece begins. Players draw these when present. The
  editor makes them from `runs`, `underline`, `strike`, `case`, `list` and `maxLines`, which players leave out.

## Timelines

A `timeline` has a `duration` in seconds and may `loop` or `autoplay`. Nodes hold `tracks`: keys for one
property on one timeline. `x`, `y` and `rotation` are **added** to where the node is, `scale` and `opacity`
**multiply**, and colours replace, so keyframes and personality can work on a node together. A timeline does
nothing until it first plays, and holds its last frame when it ends.

`write` makes words write themselves in: 0 shows none of the text and 1 shows all of it, and it multiplies like `opacity`.
The look's `writeBy` says whether that goes a letter at a time (`letters`, the default) or a whole word at a time
(`words`). A player lays the whole text out first and draws the part not yet written clear, so lines never move. `write`
can also follow an input with `bind`, so words can write themselves in as a page scrolls.

## States

Rules move a node between named states; it starts in `idle`. `states` gives a look to any of them, and the
node eases to that look when it enters the state (`duration`, `ease`).

To keep something like a dialog or a message hidden until it's needed, design it visible and give `idle` an `opacity` of 0. From
0.0.6 on it's then hidden from the first frame, and a node that a state, a timeline or a `bind` has faded out can't be pressed.
A node designed with `opacity` 0 can: it's there to be pressed.

## Fields

`field` makes a node something to type in, usually a `text` whose own text is the hint. While the design runs, the player puts a
real text field of the system over the node's box. It follows the node as it moves, turns, scales and fades.

```json
{ "id": "email", "type": "text", "look": { "x": 195, "y": 260, "width": 310, "height": 24, "text": "ada@mail.com", "align": "left" },
  "field": { "kind": "email", "label": "Email", "required": true, "wrong": "Use a whole email, like ada@me.com" } }
```

- `kind`: `text`, `email`, `password`, `number`, `amount`, `phone`, `search`, `date`, `code` (a one-time code) or `long` (many lines).
  It picks the keyboard, what the phone offers to fill in, and what fits.
- `label` is what a screen reader calls it. `hint` and `hintColor` are for while it's empty: left out, they are the node's own
  text, and its colour at 55%. `value` is what it holds at the start.
- `required`, `max` (letters, or digits for a number; a code has exactly this many) and `pattern` (a regular expression for the
  whole text) say what fits. `wrong` is what to say when it doesn't. Empty fits unless the field is `required`.
- `currency` goes before an `amount`. `autofill: false` stops the phone from filling it in.

Values are always text. An `amount` shows `₦25,000` and its value is `25000`; a `date` is `2026-12-31`.

If the document has inputs with these names, the player keeps them up to date, so rules can react: `<node id>.focused`, `.filled`
and `.wrong`. A field turns wrong when it's left, or checked, with text that doesn't fit, and right as soon as it fits. While an
input `<node id>.off` isn't 0, the field can't be edited. While an input `<node id>.shown` isn't 0, a `password` field shows what is typed instead of dots.

It sends `<node id>:changed` on every edit and `<node id>:done` on return. Apps read and set values through the player. What is
typed is never in an event's name.

`"link": { "check": true }` checks every field on the screen first, and is only followed if all of them fit. Players that don't
follow links still check, and go to the first field that is wrong.

## Dragging

`drag` lets a finger or the mouse pick a node up.

- `axis`: `x`, `y` or `both` (the default). `within`: a box in board pixels that the node stays inside. Left out, that's the
  behavior's `bounds`, or the board.
- `input`: a number input that says how far along it is, from 0 to 1. Setting the input moves the node. Down is further on `y`.
- `steps`: how many even stops it can rest on, 2 or more. `back: true`: it springs home when let go.

It sends `<node id>:picked` when pressed and `<node id>:dropped` when let go. Moved less than 6 pixels it was a tap: its press
rules run then, on letting go.

## Numbers that show

`bind` makes properties follow an input: `{ "input": "goal", "property": "x", "from": [0, 1], "to": [-320, 0] }`. As the input goes
from 0 to 1, `x` goes from -320 to 0. `property` is `x`, `y` or `rotation` (added), or `scale`, `scaleX`, `scaleY`, `opacity` or `write`
(multiplied). `time` is about how many seconds it takes to get there: 0.3 if left out, 0 for at once. Outside `from` it stays at
the nearest end.

`counts` shows an input as words in place of the node's text: `before`, then the input times `times` (100 if left out) with
`places` decimals and commas between thousands, then `after` (`%` if left out). With `"as": "time"` the number is seconds, shown
as `3:05`, or `1:02:05` from an hour on, rounded down to a whole second; `after` is then empty if left out.

## Stopping presses

A press reaches every node under it. `stops: true` keeps it from what is behind the node while the node shows. Use it for a dialog
and the dimmed page behind it.

## Scrolling

From 0.0.7. A frame with `scroll: "y"` (or `"x"`) lets its parts be moved inside it with a finger or a wheel, as far as its
furthest part reaches past its far edge. Give it `clip: true` too, so what is outside it doesn't show. How far it has scrolled,
in pixels, is the input `<id>.scroll`: rules and `bind` can follow it, and an app can set it.

A screen taller than it shows (`board.scroll`) scrolls the same way, and its input is `screen.scroll`. A node with
`fixed: true` stays where it is while the screen scrolls, like a header or tabs, and so do its parts.

A press where something can scroll waits until the finger lifts, so a finger that scrolls presses nothing. A flick carries on and
slows down, unless `reduceMotion` is on. The events `<id>:scrolled` and `screen:scrolled` come when a scroll ends.

## Buzzes and small sounds

From 0.0.7. `feel` at the top of a file turns them on: `{ "buzz": true, "sound": true }`. Both are off without it. Then a press that
a rule answers gives a `tap`, and a reaction `{ "feel": "tick" }` chooses another for that moment: `tap`, `tick` (a switch or a
step), `done` (it went well), `oops` (it went wrong) or `firm` (a thud). Only the first one asked for in a moment is felt.

Players make them in their system's own way, following the person's settings, and don't tell the app about them.

## Screen readers

`access` says what a node is to a screen reader and the keyboard. Nodes with press rules are buttons without it.

- `role`: `button`, `checkbox`, `switch`, `tab`, `progress`, `slider`, `status`, `alert`, `dialog`, `image`, `heading`, or `none` to
  leave it out. While a `dialog` shows, only its parts can be reached.
- `label`: its name. Left out, it's the node's text, then its name.
- `checked`: an input that says whether it's on: while that isn't 0, or with `is`, while it equals that number. A row of tabs can
  share one number that way.
- `off`: an input. While it isn't 0, the node can't be used with a screen reader or the keyboard.
- `value`: an input that says how far along it is, 0 to 1. `says`: words to read out when the input gets to a value, such as
  `{ "1": "Loading", "4": "Done" }`.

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

- `when` on an **input** (`{"input": "confirmed", "is": true}`, where `is` may also be `{"input": "<another>"}`: while the two
  are equal) or a **state** (`{"state": "ready"}`):
  actions apply for as long as it holds. When it stops holding, behaviors and state go back to how they were.
  `emit` and `impulse` fire once, when it starts holding.
- `when` on **hover** (`{"hover": true}`): applies while the pointer is over the node.
- `when` on a **mood** (`{"mood": "bored"}`): applies while the node is in it.
- `when` on **press** (`{"press": true}`): actions run once per press on the node. Which rules run is decided before any of them
  acts, so two rules can make a toggle.
- `when` on a **swipe** (`{"swipe": "left"}`, or `right`, `up`, `down`): actions run once when a finger or the mouse is swept
  across the node that way, at least 40 pixels and mostly one way, and lets go. Like a press, which rules run is decided first.
  Dragging something or scrolling is not a swipe; a page that scrolls up and down still lets things swipe sideways.
- Actions: `enable`, `disable` (a behavior id), `state`, `emit` (an event name sent to the app as
  `nodeId:name`), `impulse` (`[vx, vy]` px/s), `pop` (a quick squash that springs back; 1 is a firm press),
  `play` and `stop` (a timeline id).
- `{ "set": "<input>", "to": true }` sets an input: `to` is `true`, `false`, a number, `"flip"` for the other of on and off, or
  `{ "input": "<another>" }` for what that one holds then. Sets made at the same moment happen in order.
  `{ "set": "<input>", "by": 1 }` adds to it. It counts from the next step, and sends `<node id>:changed`. With `after`, it waits
  that many seconds; running it again starts the wait again.

## Inputs

`boolean`, `number`, `trigger` (true for one step). Every scene also has the built-in boolean
`reduceMotion`: when it is on, nothing moves, nodes jump straight to their targets, and avoid and follow
switch off.

## Tokens

`tokens` are named values. `tokens` on a node or the board says which one each property follows. The light value is also written in
place, so only the dark look needs them: there a player puts in the token's `dark`. A key is a look property, `shadow` (replaced
whole), `states.<state>.<property>` for the look of one state, or `hintColor` for a field's hint. Players leave out the keys
`words`, `sides`, `ends` and `gap`, and the token fields `of`, `ofDark`, `own`, `plain` and `renamed`: those are the editor's, and
so are `style` on the document and `element` on a node. `part` is too, with one use outside it: a still picture shows the nodes
that have it in the state they start in.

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
`how` is `slide` (the default), `push`, `rise`, `fade`, `grow`, `move` or `none`, `time` is in seconds (default 0.3), and going back
plays it in reverse unless `reverse` is `false`. The web player follows links. Other runtimes ignore them.

With `move` (from 0.0.8), a layer that has the same type and name on both screens, inside the same named layers, goes from where it
was to where it is now, with its size, corners and colours. Everything else fades.

With `over` (from 0.0.8), the screen is shown over this one, which waits as it is: `middle`, `top`, `bottom`, `left` or `right` says
where it sits and which side it comes from, unless `how` says otherwise. `dim` is how dark the screen behind goes (default 0.45). Going
back closes it, and so does pressing outside, unless `stay` is `true`. `swap` takes the place of the one that is over already.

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
