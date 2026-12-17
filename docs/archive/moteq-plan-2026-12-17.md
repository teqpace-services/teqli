# Moteq: product plan

Dec 17, 2026 · @Canaan Etai

## Vision

We are building a fully open-source editor and runtime that makes app and web interfaces feel alive. Elements react with physics, have personalities and respond to the people using them. They don’t replay animations fixed in advance.

**Pitch:** Rive and Lottie play motion that someone animated by hand. We simulate it. Designers give each element a rig, behaviors and a personality, and the runtime works out the motion live on the device.

**Scope:** mobile apps, web apps, and print (static frames). Games are out of scope.

**File format:** `.teq`

## Name

The name is **Moteq** (motion + Teq, said “mo-tek”). It says motion, it sits in the Teqpace family next to TeqMix and TeqBand, and the `.teq` file extension is inside the name. The command-line tool is `moteq` (`moteq build`).

Tagline: *Moteq: motion with a mind of its own.*

A web search found no product called Moteq. The closest names are Emoteq (servo motors) and FluxTeq (heat sensors), both in unrelated fields.

- [ ] Check moteq.com / moteq.dev / moteq.app on a registrar
- [ ] Reserve the name on GitHub, npm, pub.dev, crates.io, Maven and CocoaPods
- [ ] Quick trademark search for software and design tools

## Who it is for

The first users are product designers and front-end and mobile developers who want micro-interactions, onboarding, empty states, mascots and loaders that feel alive without being hand-animated frame by frame.

|  | Rive | Lottie / dotLottie | Moteq |
| --- | --- | --- | --- |
| Editor | Proprietary | Lottie Creator is proprietary | Open source |
| Runtimes | Open source | Open source | Open source |
| Motion model | Timelines + state machines + scripting | Timelines + state machines | Physics, behaviors and personality, simulated live |
| Focus | Games, characters, apps | Icons, illustrations, UI | App and web UI only, plus print export |
| Code export | No | No | Native snippets for simple transitions (Flutter, Compose, SwiftUI, CSS) |

The gap Moteq fills is that motion is worked out at runtime instead of played back. Being open source is what earns trust, and staying UI-only keeps the product focused.

## Core concepts

A Moteq scene is a tree of **elements**. Each element has a **rig**, **behaviors**, a **personality** and **inputs**. Designers configure these, and the runtime simulates the result every frame.

1. **Element.** A vector shape, group, text, image or component, with a transform and style.
2. **Rig.** How the parts are connected: parent-child bones, springs between parts, constraints (look-at, follow, limits), and soft-body points for squash and jiggle.
3. **Behaviors.** Reusable rules that drive the rig. For v0.1:
   - *Spring* — moves toward a target with stiffness, damping and mass
   - *Follow-through* — child parts lag and overshoot the parent
   - *Idle* — breathing, blinking and drift from smooth noise
   - *Attention* — notices the pointer or finger within a radius; looks, leans or shies away
   - *React* — responds to press, hover, scroll speed or a data change with an impulse, not a fixed clip
4. **Personality.** A few 0–1 sliders that map to behavior settings, so one change re-tunes everything:
   - *Energy* → spring stiffness, idle speed
   - *Curiosity* → attention radius, how long it keeps looking
   - *Shyness* → leans away instead of toward, slower to react
   - *Playfulness* → overshoot, jiggle, random fidgets
   - *Calm* → damping, less noise
5. **Inputs.** Named values the app sets at runtime (booleans, numbers, triggers, colours, text), plus built-in signals: pointer, touch, scroll, tilt, time, reduce-motion.
6. **States.** An optional simple state graph (idle → loading → success) that swaps targets or behavior settings. States change *goals*; physics handles the in-between.
7. **Moods (v2).** Values that rise and fall over time (bored, excited, tired) and shift the personality. This is what makes elements feel like they remember.

## The .teq format

A `.teq` file is a zip container that holds rigs, behaviors and parameters, not baked frames. Its spec is published and versioned from day one.

```
button.teq
├── manifest.json      # format version, scenes, inputs, entry artboard
├── scenes/main.json   # element tree, rigs, behaviors, personality, states
├── assets/            # images, fonts (subset), SVG sources
└── thumbs/cover.png   # preview for file browsers and galleries
```

- **Two encodings.** JSON while authoring, so files diff cleanly in Git. An optional compact binary build (FlatBuffers) for shipping, roughly 5–10× smaller.
- **Versioning.** `formatVersion` follows semver. Runtimes read any older minor version and skip fields they don’t know.
- **Determinism.** Same file + same inputs + same time steps = the same frames on every platform. That makes snapshot testing and print export reliable.
- **The spec is its own repo** under CC-BY, so other tools can read and write `.teq`.

## Architecture

Moteq is installable first: a Tauri desktop app built from web technology. The same build runs in the browser as a playground. One Rust core powers both the editor preview and every app runtime.

```
Editor (Svelte + TypeScript, core via WASM for live preview)
  ├── Desktop app (Tauri) — main product · Mac, Windows, Linux
  └── Web playground — same build in the browser · try and share
        │ saves and opens
        ▼
.teq file — rigs · behaviors · personality
        │ loaded by
        ▼
Moteq core (Rust, fixed timestep, same frames everywhere)
  Scene graph · Rig solver · Behaviors · Personality
        │ simulates each frame, emits a display list
        ▼
Renderer — Vello (GPU) · tiny-skia (CPU)
        │ packaged into
        ▼
Runtimes — Web (WASM, v0.1) · Flutter (v0.1) · Compose (v0.2) · SwiftUI (v0.2) · CLI
```

Each frame, the app passes inputs and signals (taps, scroll, data) to the core. The core moves the simulation one fixed step forward and returns a display list, which the renderer draws.

**Why desktop first, web second**

- Works offline and on slow connections
- Files live on disk and diff in Git, like code
- Direct GPU access for smooth previews of many springs at once
- No server costs, which suits a fully open-source project
- The web playground still gives zero-install tries, shareable previews and docs demos; real-time collaboration can come later as a hosted extra

**Stack**

| Layer | Choice |
| --- | --- |
| Core | Rust (no\_std-friendly where possible) |
| Rendering | Vello on WebGPU/Metal/Vulkan; tiny-skia CPU fallback |
| Editor UI | Svelte + TypeScript |
| Desktop shell | Tauri 2 |
| Bindings | wasm-bindgen (web), flutter\_rust\_bridge (Flutter), UniFFI (Kotlin, Swift) |

## Licensing and sustainability

Everything is open source. Runtimes get the most permissive licence so companies adopt them; the editor gets a copyleft licence so it stays open.

| Part | Licence | Why |
| --- | --- | --- |
| Runtimes (core, platform bindings) | MIT OR Apache-2.0 | Standard for Rust; no legal friction for apps |
| Editor (desktop + web playground) | MPL-2.0 | Changes to editor files stay open; plugins can use any licence |
| `.teq` spec | CC-BY-4.0 | Anyone can build compatible tools |
| Examples and starter files | CC0 | Copy-paste freely |

### Funding

Every line of Moteq stays open source. Money comes from work and support around the project, never from locking features away. Early income comes from hire-us work and donations. Big sponsors come once there’s a demo people share.

**1. Hire the Moteq team (main income)**

Anyone, from solo founders to large companies, can hire us for something unique:

- Custom living mascots, onboarding flows, loaders and empty states for their app
- A full motion system for a brand: personality presets, behaviors, guidelines
- Integrating Moteq into an existing Flutter, web, Android or iOS app
- Paid feature work: a company funds a runtime or behavior it needs, and we release it open source for everyone
- Support retainers with a guaranteed response time, and team workshops

Every example file and case study points back to a “Hire us” page.

**2. Donations and sponsorships**

- GitHub Sponsors and Open Collective (public ledger, so donors see where money goes)
- Paystack or Flutterwave link for donors in Nigeria and across Africa
- Sponsor tiers: supporter ($5/mo), startup ($100/mo, logo in README), company ($1,000/mo, logo on site + issue triage priority)

**3. Companies that benefit from Moteq**

Pitch them once the Phase 0 demo exists. Lead with a 20-second clip and usage numbers, then ask for a monthly sponsorship, engineer time or cloud credits.

| Who | Why they’d care | Ask |
| --- | --- | --- |
| Google (Flutter, Android, Chrome DevRel) | Moteq makes Flutter and Compose apps feel premium; strong Flutter runtime | Sponsorship, showcase in Flutter/Android channels |
| JetBrains | Kotlin + Compose runtime; they back open-source dev tooling | Sponsorship, free IDE licences for contributors |
| Design tools (Figma, Framer, Canva, Penpot) | Import/export plugins bring motion to their users | Sponsorship, plugin partnership |
| Web platforms (Vercel, Netlify, Cloudflare) | Living web UI demos on their platform | Hosting credits for docs and playground |
| Rust ecosystem companies | Showcase Rust + WASM in a design product | Sponsorship, conference talk slots |

**4. Open-source grants (no equity, no strings)**

- NLnet’s [NGI Zero Commons Fund](https://nlnet.nl/news/2026/20260302-announce-commons-fund.html) gives grants to free and open-source projects and runs a new call every two months; earlier rounds included content-creation and design tools. Apply once the spec repo and Phase 0 demo are public.
- Look into Rust Foundation grants and the [GitHub Secure Open Source Fund](https://github-pages.ucl.ac.uk/open-source/funding/) later, once other projects depend on the runtimes.

**5. Small extras**

- Paid courses and workshops on motion design with Moteq
- Premium `.teq` packs (the source is still open; buyers pay for convenience and licence clarity)
- Optional hosted sync and share links for teams who don’t want to self-host; that code is open too

Add a contributor licence agreement (CLA) or DCO sign-off from the first outside PR, so licensing stays clean.

## v0.1 MVP

v0.1 succeeds if a designer can build one living button and one mascot in the desktop editor, export a `.teq`, and drop it into a Flutter app and a web page in under 10 minutes.

**In scope**

- [ ] Desktop editor (Tauri) for Mac, Windows and Linux, plus the same build as a web playground
- [ ] Drawing: rectangles, ellipses, paths (pen tool), groups, text, image import, SVG import
- [ ] Rig: parent-child bones, spring links, look-at and follow constraints, limits
- [ ] Behaviors: spring, follow-through, idle noise, attention (pointer/touch), react (press, hover, scroll)
- [ ] Personality sliders: energy, curiosity, shyness, playfulness, calm
- [ ] Inputs: boolean, number, trigger; built-in pointer, scroll, time, reduce-motion
- [ ] Simple state graph (3–5 states)
- [ ] Live preview with a fake phone frame and an input panel
- [ ] Runtimes: Web (WASM + Canvas/WebGPU) and Flutter
- [ ] Exports: `.teq`, SVG and PNG frame, PDF frame for print
- [ ] 10 example files and a docs site

**Not in v0.1**

- Compose, SwiftUI, React Native runtimes (v0.2)
- Moods, behavior trees, scripting (v2)
- Real-time collaboration, cloud sync
- CMYK and bleed print export, video and dotLottie baking
- Plugins and marketplace

## Roadmap

Phase 0 is a six-week proof that physics and personality actually feel alive. The editor gets built only after that gate passes. The estimates below assume one to two engineers.

| Phase | Timing | Work | Gate |
| --- | --- | --- | --- |
| **0 · Prove the feel** | Weeks 1–6 | Rust spring solver; WASM cursor demo; low-end Android test | Designers say it feels alive |
| **1 · v0.1 first release** | Months 2–5 | Desktop editor; Web + Flutter runtimes; SVG, PNG, PDF export | Public v0.1; 10-minute test passes |
| **2 · v0.2 more platforms** | Months 6–8 | Compose + SwiftUI; print (CMYK, bleed); bake to dotLottie, video | 3 apps ship with Moteq in production |
| **3 · v1.0 moods** | Months 9–12 | Moods, behavior trees; plugins, scripting; hosted sync, collab | v1.0 release |

If Phase 0 doesn’t convince designers, change the behavior model before writing any editor UI. Every later phase depends on this one.

## Demo ideas

**Shy Delete button.** A "delete file" modal asks the person to type DELETE to confirm. Until the box says DELETE, the Delete/Confirm button won't let itself be tapped. As the cursor or finger comes close, it slides away, squashes against the edge of the modal, and peeks back once the pointer leaves. When DELETE is typed, it settles down, stops dodging, and can be pressed.

- **Shows off:** the attention behavior (pointer and touch range), the shyness slider, springs with constraints (it never leaves the modal), and an app input (`confirmed`) changing behavior live
- **Touch screens:** phones have no hover, so the button dodges on touch-down, before the tap completes, and the press never lands
- **Accessibility:** keyboard Enter only works once DELETE is typed; with reduce-motion on, the button is simply disabled instead of dodging

## Repo structure

One monorepo for code; the spec and the docs site each get their own repo.

```
moteq/
├── core/            # Rust: scene graph, rig solver, behaviors, sim loop, .teq IO
├── render/          # Rust: display list → Vello (GPU) and tiny-skia (CPU fallback)
├── bindings/
│   ├── wasm/        # wasm-bindgen → @moteq/web (npm)
│   ├── flutter/     # flutter_rust_bridge → moteq (pub.dev)
│   ├── android/     # UniFFI + Kotlin → Compose (v0.2)
│   └── apple/       # UniFFI + Swift → SwiftUI (v0.2)
├── editor/          # Svelte + TypeScript UI
├── desktop/         # Tauri shell around editor/
├── cli/             # moteq validate | build | render-frame | bake
├── examples/        # .teq samples + demo apps
└── tests/golden/    # same-frame snapshot tests across platforms

moteq-spec/          # .teq format spec (CC-BY)
moteq-docs/          # docs site + playground host
```

CI runs the golden-frame tests on every runtime, so a file looks identical everywhere.

## Risks

| Risk | Impact | Mitigation |
| --- | --- | --- |
| Scope creep into a full design tool (Figma-like) | Never ships | Hard MVP line; import SVG instead of building every drawing tool |
| Physics feels “floaty” or random, not alive | Core promise fails | Prototype behaviors first (Phase 0); tune personality presets with real designers |
| Battery and CPU use on low-end Android | Apps reject it | Sleep when settled; fixed budget per frame; benchmark on a low-end phone from week 1 |
| Frames differ across platforms | Trust breaks | One Rust core, fixed timestep, golden-frame CI |
| Rive or LottieFiles ships the same idea | Less room | Lead on open source + UI focus + personality model; build community early |
| Small team, big surface area | Burnout, slow progress | Web + Flutter only for v0.1; invite contributors to the Compose/SwiftUI bindings |
| Accessibility complaints | Adoption blocked | Respect reduce-motion by default; documented guidelines on calm motion |

## Open decisions and next steps

**Decisions needed**

- Name chosen: Moteq; confirm the domain and package names are free
- Team for Phase 0: solo, or 1–2 contributors (Rust + Svelte)
- Renderer per platform: Vello everywhere, or the native canvas on Flutter/Android/iOS (smaller binaries, less identical output)
- Public from day one, or private until the Phase 0 demo works

**First two weeks**

- [ ] Lock the name; register the domain, GitHub org and package names
- [ ] Write the first draft of the `.teq` v0 schema (elements, springs, one behavior)
- [ ] Build a Rust spring + follow-through solver with a fixed timestep
- [ ] Run it in the browser via WASM: one blob that follows the cursor with a personality slider
- [ ] Test it on a low-end Android phone through Flutter
- [ ] Record a 20-second demo clip; it becomes the README and the first social post
