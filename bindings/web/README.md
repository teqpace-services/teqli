# @teqpace/teqli

Web runtime for [Teqli](https://teqli.teqpace.com), the open-source design tool where designs come alive.
This is a **Phase 0 preview**: it loads `.teq` v0 files and runs their physics and personality live,
from a ~250 KB WebAssembly build of the Rust core. 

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

The API will change before 0.1. Licence: MIT OR Apache-2.0.
