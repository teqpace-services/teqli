# 06 · Teqons inside Teqli

Teqons (`../teqons`) is Teqpace's open-source icon set: 982 icons in 30 sections, two colours, styles `line` (default), `mono` and `soft3d`, an optional `tile`, weights `thin` / `regular` / `bold`, and `round` or `sharp` corners. Default colours are Teqpace navy `#011B33` and red `#BC2229`.

## How it appears in Teqli

- **Icons panel** in the Assets sidebar: search by name and section, filter by style.
- **A Teqon is a node type** (`type: "teqon"`), not a pasted SVG. You can change style, weight, corners, tile and both colours at any time, and swap the icon while keeping its size and position.
- **Tied to brand and tokens.** Primary and secondary colours can point at token colours, so changing the brand kit recolours every Teqon at once (and switches with light/dark mode).
- **Animatable.** Both colours, stroke weight, tile and each icon's two layers (primary/secondary) are separate tracks in Animate mode.
- **Behavior presets per icon** (Phase 2), for example:
  - bell rings when a `count` input goes up
  - heart pops and bursts on tap
  - wallet opens slightly on hover
  - arrow nudges in its direction on hover
  - check draws itself on success

## Work needed in the Teqons repo

- [ ] Publish a machine-readable manifest (names, sections, tags, layer IDs for primary/secondary parts)
- [ ] Make sure every icon's primary and secondary parts are separate, named SVG groups
- [ ] Add a Rust crate or JSON bundle Teqli can embed at build time
- [ ] Define the first 20 icon behavior presets as `.teq` snippets

## Two-way benefit

Every Teqon in Teqli shows off the alive system; every Teqli user becomes a Teqons user. The Teqons site can link "Make it alive in Teqli" on each icon page.
