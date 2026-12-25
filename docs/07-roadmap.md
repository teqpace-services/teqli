# 07 · Roadmap

Estimates assume 1–2 engineers. Each phase has a gate; don't start the next phase until it passes.

## Phase 0 · Prove the feel (weeks 1–6)

**Goal:** show that physics + personality feel alive, and run fast enough on cheap phones.

- [x] `.teq` v0 schema draft (nodes, look, springs, one behavior)
- [x] Rust core: fixed-timestep spring solver, follow-through, idle noise, attention, avoid
- [x] Personality sliders mapped to behavior settings
- [x] WASM browser demo: blob mascot that follows the cursor, with sliders
- [x] Shy Delete button demo (web)
- [ ] Flutter test app on a low-end Android phone (target 60 fps, under 5% CPU when settled). App runs and reacts to touch on an Android emulator set up like a cheap Infinix; on a Samsung SM-S948B (top-end, 19 Dec 2026) it holds 60 fps, uses 16–21% of one core while the 17-layer cat moves and 0% when settled. A cheap phone still to do
- [x] 20-second demo clip: [site/media/teqli-demo.mp4](../site/media/teqli-demo.mp4)

**Gate:** 5+ designers try the demo and say it feels alive; the phone runs it smoothly.

**Gate status (18 Dec 2026): still open.** Phase 1 was started anyway, by decision. Still needed: reactions from 5+ designers, and a run on a real cheap phone. If either goes badly, change the behavior model before building much more editor.

## Phase 1 · Teqli 0.1 (months 2–5)

**Goal:** a designer can build living UI pieces and ship them.

- [x] Web editor, first version: [editor/](../editor/)
- [x] Desktop editor (Tauri) from the same build: [desktop/](../desktop/). Runs on a Mac; the **Desktop apps** workflow builds all three and checks the editor in each system's web view. Not signed
- [x] Design mode basics: rectangles, ellipses, text, select, move, snap, resize, turn, align, layers, undo, copy and paste
- [x] Design mode, the rest: pen and node editing, booleans, gradients, shaped text with correct diacritics and fonts, images, SVG import
- [x] Frames, groups, auto-layout, constraints, components with variants
- [x] App screen, Component and Animated asset board types
- [x] Animate mode: timeline, keyframes, easing
- [x] Behave mode basics: attached parts, one-click eyes, behaviors, personality presets and sliders, When/Then builder, inputs, live Play
- [x] Behave mode, the rest: state graph, looks that change with state, parts that swing from a hinge (ears, tails). Bones that bend one shape are not planned for 0.1
- [x] Teqons panel with live recolour
- [x] Runtimes draw any v0 file: web `<teqli-player>`, Flutter `TeqliView`
- [ ] Runtimes published: npm `@teqpace/teqli`, pub.dev `teqli`. Both packages are ready; publishing needs an account owner to sign in
- [x] Exports: `.teq`, PNG, SVG
- [x] Exports: JPG, PDF
- [x] CLI: validate, build, render: [cli/](../cli/)
- [x] 10 example files ([examples/](../examples/)); docs site at teqli.teqpace.com/docs, from [docs/guide/](guide/)

**Gate:** the ten-minute test passes ([02-product-spec.md](02-product-spec.md)); public 0.1 release.

**Gate status:** a script does the ten-minute test without the Teqon step (`pnpm e2e` in `editor/`), and the file it exports also plays in the Flutter app on an emulator. A real designer still has to do it.

## Phase 2 · Teqli 0.2 (months 6–8)

**Goal:** non-designers can make everyday graphics; more platforms.

- [x] Graphic board type, template gallery (100+ templates), brand kit, one-click resize
- [x] Simple mode with "make it alive" presets
- [x] Text effects, text on path, masks, blend modes, stroke options, design tokens with light/dark
- [x] Teqon behavior presets (20)
- [x] Runtimes: Jetpack Compose, SwiftUI
- [x] Video export (MP4, WebM, GIF); code snippets for simple transitions
- [x] Share link to web preview

**Gate:** 3 apps in production use Teqli runtimes; 100 public templates.

## Phase 3 · Teqli 0.3 (months 9–11)

**Goal:** print and images.

- [x] Print board type: paper sizes, CMYK, spot colours, ICC, bleed, crop marks, PDF/X-1a and PDF/X-4
- [x] Image tools: non-destructive adjustments, filters, cutting out a plain background
- [x] Cutting a subject out of a busy photo, in the browser: a first try by itself, then a stroke where it is wrong
- [x] Mesh gradients, shape blends
- [x] Data merge (template + CSV)
- [x] Import Lottie JSON; export dotLottie
- [ ] Import Figma frames (the plugin is written, not yet tried in Figma)

**Gate:** real print jobs (flyer, roll-up banner, business cards) come out correctly at a commercial print shop in Lagos.

## Phase 4 · Teqli 1.0 (months 12–15)

**Goal:** teams and depth.

- [x] Moods
- [x] Plugins API
- [x] Working together: inviting people, comments and shared history, all kept in the owner's Google Drive
- [x] Shared libraries across files
- [x] Saving in the owner's own Google Drive, with a short link. This took the place of hosted sync: Teqli keeps no designs and no accounts
- [x] Seeing each other's changes as they happen, and following somebody's screen (a small relay that can't read them, `mcp/online/live.js`)
- [x] React Native wrapper
- [x] File-format compatibility promise for 1.x

**Gate:** 1.0 release.

## After 1.0 (ideas, not commitments)

- Sandboxed scripting for advanced behaviors
- AI helpers: brief → layout, auto-rig a mascot, generate template variants
- Tablet editing (iPad, Android tablets) with pencil support
- Marketplace for templates and behavior packs (open source, paid convenience)
