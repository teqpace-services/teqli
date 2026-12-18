# Teqli: master plan

17 Dec 2026 · Canaan Etaigbenu · Teqpace

This is the top-level plan. Each section links to a detailed doc in `docs/`.

## 1. In one paragraph

Teqli is a fully open-source design tool where designs come alive. One canvas covers app screens (like Figma), everyday graphics from templates (like Canva), vector and print work (like CorelDraw), basic image editing (like Photoshop) and live, reactive motion (like Rive, but simulated with physics and personality instead of hand-keyed). Every design is saved as a `.teq` file that plays natively in apps through small open-source runtimes, or exports to PNG, SVG, PDF and video.

Tagline: **Teqli — design that comes alive.**

## 2. Why this, and why us

- Figma and Canva are excellent at design, but their output is static: a picture plus specs that developers rebuild by hand.
- Rive and Lottie make motion that runs in apps, but they are animation tools, not general design tools, and their editors are closed.
- Nobody offers one open-source tool where you design the whole screen or graphic *and* it behaves live in the shipped app.
- Teqpace already has the pieces to start: Teqons (982 open-source duotone icons) and the Moteq motion plan (Rust core, physics, personality), which becomes Teqli's motion engine.

Details: [docs/01-vision-and-positioning.md](docs/01-vision-and-positioning.md)

## 3. The core idea: one engine, many modes

Fitting five tools into one without bloat comes down to three rules.

1. **Every element is the same kind of object.** Each node has a *Look* (shape, fills, text, image adjustments), *Motion* (timeline keyframes) and *Behavior* (states, reactions, personality). A button, a flyer headline and an icon are all nodes.
2. **Board types set defaults, not features.** When you create a board you choose App screen, Component, Graphic, Print or Animated asset. Each turns on the right panels and defaults; the engine and file underneath are identical.
3. **Three modes on one canvas.** *Design* (draw and lay out), *Animate* (timeline), *Behave* (wire triggers to responses, set personality). Switching modes is like switching tabs, not apps.

A **Simple mode** shows roughly 20% of the tools for Canva-type users; **Pro mode** shows everything.

Details: [docs/02-product-spec.md](docs/02-product-spec.md), [docs/03-behavior-and-personality.md](docs/03-behavior-and-personality.md)

## 4. What we take from each tool

| From | We take | We skip (for a long time) |
|---|---|---|
| Figma | Frames, components, variants, auto-layout, constraints, design tokens, comments, later multiplayer | Dev Mode clone, FigJam whiteboard |
| Canva | Templates, brand kits, one-click resize, simple panels, text effects | Stock media marketplace, docs and websites |
| CorelDraw | Pen and node tools, boolean shape operations, gradients and mesh fills, CMYK, bleed, crop marks, PDF/X | Large-format and plotter features |
| Photoshop | Layers, masks, blend modes, non-destructive adjustments and filters, crop, background removal | Painting brushes, heavy retouching, 3D |
| Rive / Lottie | Timeline, keyframes, state graph, runtime playback in apps | Game-engine features, scripting (until v2) |
| **Teqli's own** | Physics rigs, behaviors, personality sliders, moods, Teqons as live icons | — |

## 5. Architecture in short

One Rust core powers the editor preview, every app runtime and every export, so a design looks and behaves the same everywhere.

```
Editor UI (Svelte + TypeScript)
  ├─ Desktop app (Tauri 2): main product, Mac / Windows / Linux
  └─ Web app (same build, core via WASM): try, share, review
                │ saves / opens .teq
                ▼
Teqli core (Rust)
  document model · layout · text · vector & raster ops
  timeline · state graph · physics rigs · behaviors · personality
                │ display list
                ▼
Renderer: Vello (GPU) · tiny-skia (CPU fallback)
                │
   ┌────────────┼─────────────────────┐
Runtimes      Static export          Motion export
Web, Flutter, PNG, JPG, SVG,         MP4, GIF, WebM,
Compose,      PDF, print PDF/X       dotLottie (baked)
SwiftUI
```

Details: [docs/04-architecture.md](docs/04-architecture.md), [docs/05-teq-format.md](docs/05-teq-format.md)

## 6. Phases

Each phase adds a board type or a mode to the same engine. We never start a second product.

| Phase | Timing (1–2 engineers) | Delivers | Gate to move on |
|---|---|---|---|
| 0 · Prove the feel | Weeks 1–6 | Rust physics + personality core, WASM cursor demo, Flutter test on a low-end Android | Designers say "it feels alive" |
| 1 · Teqli 0.1 | Months 2–5 | Desktop + web editor; Design, Animate, Behave modes; App and Animated boards; Teqons panel; Web + Flutter runtimes; PNG/SVG/PDF export | A designer builds a living button and mascot and ships them in a Flutter app and a web page in under 10 minutes |
| 2 · Teqli 0.2 | Months 6–8 | Graphic board (templates, brand kits, resize), Simple mode, Compose + SwiftUI runtimes, video export | 3 apps in production; 100 public templates |
| 3 · Teqli 0.3 | Months 9–11 | Print board (CMYK, bleed, PDF/X), image tools (masks, adjustments, filters, background removal) | Real print jobs succeed at a Lagos print shop |
| 4 · Teqli 1.0 | Months 12–15 | Moods, plugins, comments, multiplayer collaboration, hosted sync (optional, open source) | 1.0 release |

Phase 0 is the critical gate. If the motion doesn't feel alive, change the behavior model before building editor UI.

Details: [docs/07-roadmap.md](docs/07-roadmap.md)

## 7. Name, domain, packages

- **Name:** Teqli (TEK-lee). Chosen 17 Dec 2026, replacing Moteq.
- **Website:** teqli.teqpace.com for now. teqli.com is parked and listed for sale ($6,995 on GoDaddy).
- **Free as of 17 Dec 2026:** npm `teqli`, PyPI `teqli`, crates.io `teqli`; GitHub `teqli` very likely free.
- **To claim:** GitHub org `teqli`, npm `teqli` + `@teqli/*`, crates `teqli`, pub.dev `teqli`, and teqli.app / teqli.dev if a registrar confirms they're free.

Details: [docs/08-name-and-brand.md](docs/08-name-and-brand.md)

## 8. Licensing and money

Everything stays open source. Runtimes are MIT OR Apache-2.0, the editor is MPL-2.0, the `.teq` spec is CC-BY-4.0. Income comes from hire-us work (custom living mascots, motion systems, integrations), sponsorships and donations, open-source grants, courses, and optional hosted sync. No features are locked away.

Details: [docs/09-licensing-and-funding.md](docs/09-licensing-and-funding.md)

## 9. Biggest risks

1. **Scope.** Five tools in one can swallow a small team for years. The phase gates and "board type, not new product" rule exist to stop this.
2. **The motion might not feel alive.** Phase 0 tests this before any editor work.
3. **Performance on low-end Android.** Benchmark from week 1; elements sleep when settled.
4. **Big players copy the idea.** Lead on open source, the personality model and community.

Details: [docs/10-risks-and-decisions.md](docs/10-risks-and-decisions.md)

## 10. Open decisions

- Renderer on mobile: Vello everywhere (identical frames) or native canvases (smaller binaries)
- How big a role AI help plays (e.g. "generate a flyer from this brief", auto-rig a mascot). Not core for 0.1.
- Relationship with Qutta (Teqpace's AI creative subscription): separate product, or Qutta uses Teqli's engine for graphics

## 11. First two weeks

- [ ] ~~Create the GitHub org `teqli`~~ (repo lives under the Teqpace org instead); reserve npm, crates.io and pub.dev names (needs a signed-in account for each)
- [ ] Point teqli.teqpace.com at a one-page "coming soon" site with an email signup
- [x] Draft the `.teq` v0 schema (nodes, look, springs, one behavior): [spec/](spec/)
- [x] Build the Rust spring + follow-through solver with a fixed timestep: [core/](core/)
- [x] Run it in the browser via WASM: a blob that follows the cursor, with a personality slider: [demos/web/](demos/web/)
- [ ] Run the same core in Flutter on a low-end Android phone (app built: [demos/flutter/](demos/flutter/); not yet measured on a low-end phone)
- [x] Build the shy Delete button demo ([docs/11-demos.md](docs/11-demos.md)), web and Flutter
- [x] Record a 20-second clip; it becomes the README hero and the first social post: [site/media/](site/media/) (not posted yet)
