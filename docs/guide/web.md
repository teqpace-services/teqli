# Teqli on the web

## The quick way

```html
<script type="module" src="https://teqli.teqpace.com/bindings/web/player.js"></script>
<teqli-player src="button.teq.json" style="max-width: 400px"></teqli-player>
```

It draws the design at any size, sleeps when nothing moves and respects reduced motion. To host it yourself, copy
`player.js`, `teqli.js` and `teqli.wasm` from [bindings/web](https://github.com/teqpace-services/teqli/tree/main/bindings/web),
or run [`teqli build --page`](cli.html).

## Talking to it

```js
const design = document.querySelector("teqli-player");

design.setInput("confirmed", true);
design.play("intro"); // a timeline
design.stop("intro");

design.addEventListener("teqli", (e) => {
  console.log(e.detail.node, e.detail.event); // "button", "pressed"
});
```

`node` is the layer's id in the file and `event` is the name you gave it in the reaction.

## Other pictures

**Export** also saves PNG, JPG, SVG and PDF files of the design at rest. In a PDF, text stays text.
