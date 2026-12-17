# 04 · Architecture

## Principles

1. **One core.** The same Rust core runs the editor preview, every runtime and every export. What you see is exactly what ships.
2. **Desktop first, web second.** Offline, local files, GPU access, no server costs. The web build is the same app for trying, sharing and reviewing.
3. **Local-first files.** `.teq` files live on disk and diff in Git. Cloud sync is optional and open source.
4. **Collaboration-ready data model.** Every node has a stable ID and changes are operations, so a CRDT (Yjs or Automerge) can be added in Phase 4 without rewriting.

## Stack

| Layer | Choice | Notes |
|---|---|---|
| Core | Rust | Document model, layout, text, vector ops, raster ops, timeline, state graph, physics, `.teq` IO |
| Layout | Taffy (flexbox/grid in Rust) | Powers auto-layout |
| Text | Parley / cosmic-text + HarfBuzz-class shaping (rustybuzz) | Complex scripts and Yoruba diacritics must be right from P1 |
| Vector ops | kurbo, Lyon or i_overlay for booleans | Candidates; pick in Phase 1 |
| Renderer | Vello (GPU: Metal, Vulkan, DX12, WebGPU); tiny-skia CPU fallback | Raster filters as GPU compute shaders |
| Colour | lcms2 or qcms for ICC/CMYK | Phase 3 |
| PDF | krilla (Rust PDF writer) | Candidate; PDF/X in Phase 3 |
| Video | ffmpeg via sidecar in desktop app; WebCodecs in browser | Phase 2 |
| Editor UI | Svelte + TypeScript | Core via WASM for live preview |
| Desktop shell | Tauri 2 | Mac, Windows, Linux |
| Bindings | wasm-bindgen (web), flutter_rust_bridge (Flutter), UniFFI (Kotlin, Swift) | |
| Collaboration | Yjs or Automerge | Phase 4 |
| Background removal | Small on-device segmentation model (ONNX) | Phase 3 |

## Data flow

```
App / editor sends inputs + signals (tap, scroll, data)
        │
        ▼
Teqli core: step simulation (fixed timestep) → layout → build display list
        │
        ▼
Renderer draws display list (GPU or CPU)
        │
        ▼
Screen / PNG / PDF / video frame
```

## Editor structure

- **Shell:** Tauri app with native menus, file dialogs, recent files, auto-update
- **Panels:** Layers, Assets (components, Teqons, images), Properties, Timeline, Behave, Inputs, Brand kit, Templates
- **Canvas:** WebGPU surface rendered by the core via WASM in the web build; native GPU surface in desktop
- **Plugins (P4):** sandboxed JS/WASM plugins with a documented API; MPL-2.0 lets plugins use any licence

## Runtimes

| Runtime | Package | Phase |
|---|---|---|
| Web | `@teqli/web` (npm): `<teqli-player src="button.teq">` web component + JS API | P1 |
| Flutter | `teqli` (pub.dev): `TeqliView(file: ..., inputs: ...)` | P1 |
| Android / Compose | `com.teqpace.teqli` (Maven) | P2 |
| iOS / SwiftUI | `Teqli` (Swift Package) | P2 |
| React Native | wrapper over native runtimes | P4 |
| CLI | `teqli` crate / binary: `teqli validate`, `teqli build`, `teqli render`, `teqli bake` | P1 |

Each runtime exposes: load file, set input, fire trigger, listen to events, pause/resume, respect reduce-motion.

## Repo layout

```
teqli/                  # monorepo
├── core/               # Rust: document, layout, text, vector, raster, timeline, physics, .teq IO
├── render/             # Rust: display list → Vello (GPU), tiny-skia (CPU)
├── bindings/
│   ├── wasm/           # → @teqli/web
│   ├── flutter/        # → teqli (pub.dev)
│   ├── android/        # → Compose (P2)
│   └── apple/          # → SwiftUI (P2)
├── editor/             # Svelte + TypeScript UI
├── desktop/            # Tauri shell
├── cli/                # teqli validate | build | render | bake
├── templates/          # starter templates (CC0)
├── examples/           # .teq samples + demo apps
├── docs/               # this folder
└── tests/golden/       # same-frame snapshot tests on every runtime

teqli-spec/             # .teq format spec (CC-BY-4.0)
teqli-site/             # teqli.teqpace.com: landing, docs, web playground
```

Teqons stays its own repo and is consumed as a package.

## CI

- Unit tests per crate
- Golden-frame tests: render the same files on web, Flutter, Android, iOS and compare pixels
- Performance budget test on a low-end Android device farm (or a physical phone in the office)
- Release builds for Mac (signed and notarised), Windows (signed), Linux (AppImage, deb)
