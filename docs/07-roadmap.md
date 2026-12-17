# 07 · Roadmap

Estimates assume 1–2 engineers. Each phase has a gate; don't start the next phase until it passes.

## Phase 0 · Prove the feel (weeks 1–6)

**Goal:** show that physics + personality feel alive, and run fast enough on cheap phones.

- [x] `.teq` v0 schema draft (nodes, look, springs, one behavior)
- [x] Rust core: fixed-timestep spring solver, follow-through, idle noise, attention, avoid
- [x] Personality sliders mapped to behavior settings
- [x] WASM browser demo: blob mascot that follows the cursor, with sliders
- [x] Shy Delete button demo (web)
- [ ] Flutter test app on a low-end Android phone (target 60 fps, under 5% CPU when settled). App built and tested on the host; phone measurement still to do
- [ ] 20-second demo clip

**Gate:** 5+ designers try the demo and say it feels alive; the phone runs it smoothly.

## Phase 1 · Teqli 0.1 (months 2–5)

**Goal:** a designer can build living UI pieces and ship them.

- [ ] Desktop editor (Tauri) for Mac, Windows, Linux + same build on the web
- [ ] Design mode: shapes, pen and node editing, booleans, gradients, text (with correct diacritics), images, SVG import
- [ ] Frames, groups, auto-layout, constraints, components with variants
- [ ] App screen, Component and Animated asset board types
- [ ] Animate mode: timeline, keyframes, easing
- [ ] Behave mode: rigs, behaviors, personality presets, state graph, When/Then builder, inputs
- [ ] Teqons panel with live recolour
- [ ] Runtimes: `@teqli/web`, Flutter `teqli`
- [ ] Exports: `.teq`, PNG, JPG, SVG, PDF
- [ ] CLI: validate, build, render
- [ ] 10 example files; docs site at teqli.teqpace.com

**Gate:** the ten-minute test passes ([02-product-spec.md](02-product-spec.md)); public 0.1 release.

## Phase 2 · Teqli 0.2 (months 6–8)

**Goal:** non-designers can make everyday graphics; more platforms.

- [ ] Graphic board type, template gallery (100+ templates), brand kit, one-click resize
- [ ] Simple mode with "make it alive" presets
- [ ] Text effects, text on path, masks, blend modes, stroke options, design tokens with light/dark
- [ ] Teqon behavior presets (20)
- [ ] Runtimes: Jetpack Compose, SwiftUI
- [ ] Video export (MP4, WebM, GIF); code snippets for simple transitions
- [ ] Share link to web preview

**Gate:** 3 apps in production use Teqli runtimes; 100 public templates.

## Phase 3 · Teqli 0.3 (months 9–11)

**Goal:** print and images.

- [ ] Print board type: paper sizes, CMYK, spot colours, ICC, bleed, crop marks, PDF/X-1a and PDF/X-4
- [ ] Image tools: non-destructive adjustments, filters, background removal
- [ ] Mesh gradients, shape blends
- [ ] Data merge (template + CSV)
- [ ] Import Figma files and Lottie JSON; export dotLottie

**Gate:** real print jobs (flyer, roll-up banner, business cards) come out correctly at a commercial print shop in Lagos.

## Phase 4 · Teqli 1.0 (months 12–15)

**Goal:** teams and depth.

- [ ] Moods
- [ ] Plugins API
- [ ] Comments and real-time multiplayer (CRDT)
- [ ] Shared libraries across files
- [ ] Optional hosted sync (open source, self-hostable)
- [ ] React Native wrapper
- [ ] File-format compatibility promise for 1.x

**Gate:** 1.0 release.

## After 1.0 (ideas, not commitments)

- Sandboxed scripting for advanced behaviors
- AI helpers: brief → layout, auto-rig a mascot, generate template variants
- Tablet editing (iPad, Android tablets) with pencil support
- Marketplace for templates and behavior packs (open source, paid convenience)
