# @teqpace/teqli

Web runtime for [Teqli](https://teqli.teqpace.com), the open-source design tool where designs come alive.
This is an **early preview**: it loads `.teq` v0 files and runs their physics and personality live,
from a ~500 KB WebAssembly build of the Rust core.

## The quick way

```html
<script type="module" src="https://teqli.teqpace.com/bindings/web/player.js"></script>
<teqli-player src="button.teq.json"></teqli-player>
```

It draws the design, runs it, sleeps when nothing moves and respects reduced motion.

```js
const el = document.querySelector("teqli-player");
el.setInput("confirmed", true);
el.addEventListener("teqli", (e) => console.log(e.detail.node, e.detail.event));
```

Designs can have [fields](../../spec/README.md#fields) to type in. They are real inputs, so autofill, pasting and screen readers work:

```js
el.value("email");              // what was typed. An amount is plain digits: "25000"
el.setValue("email", "ada@mail.com");
el.values();                    // all of them, by node id
el.check();                     // marks the wrong ones, goes to the first, returns whether all fit
el.input("goal");               // an input's value now, also when the design changed it
```

A field's `changed` and `done` events carry `e.detail.value`. For a password too: don't log those.

`documentSvg(doc)` makes a still picture of a design, without running it.

## Drawing it yourself

```js
import { loadTeqli, runLoop } from "@teqpace/teqli";

const teqli = await loadTeqli();               // loads teqli.wasm next to teqli.js
const scene = teqli.load(await (await fetch("button.teq.json")).text());
const i = scene.nodeIndex("n_delete");

canvas.onpointermove = (e) => { scene.setPointer(e.offsetX, e.offsetY); loop.wake(); };
scene.setInput("confirmed", true);              // app inputs drive behavior rules

const loop = runLoop(scene, () => {
  const n = scene.node(i);                      // x, y, scaleX, scaleY, rotation, lookX, lookY, blink…
  draw(n);
});
```

With things to drag, call `scene.pointerUp(x, y)` when a press ends. Fields, numbers as words and screen reader support are in
`player.js`, not in the engine: without it they are yours to make.

Tests, in Chrome: `node bindings/web/tests/player.mjs`, after `npm install` in `editor/`.

The API will change before 0.1. Licence: MIT OR Apache-2.0.
