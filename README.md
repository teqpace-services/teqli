# Teqli

**Design that comes alive.**

[![A Delete button that runs from the pointer until you type DELETE, then a mascot in the Teqli editor](site/media/teqli-demo.gif)](https://teqli.teqpace.com)

Teqli is an open-source, all-in-one design tool by [Teqpace](https://teqpace.com). You design app screens, graphics and print work on one canvas, and every element can move and react like it has a mind of its own. The same file plays live in Flutter, web, Android and iOS apps, or exports to PNG, SVG and print-ready PDF.

- **Think of it as:** Figma's components and layout + Canva's templates + CorelDraw's vectors and print + a short list of Photoshop's image tools + Rive-style live motion, in one engine.
- **File format:** `.teq`
- **Icons:** Teqons, built in (986 duotone icons, recolourable and animatable)
- **License:** fully open source (runtimes MIT OR Apache-2.0, editor MPL-2.0, spec CC-BY-4.0, examples CC0). Everything outside `editor/`, `desktop/`, `mcp/` and `plugins/` is MIT OR Apache-2.0 ([LICENSE-MIT](LICENSE-MIT), [LICENSE-APACHE](LICENSE-APACHE)), except the Inter font used for exports (SIL Open Font License).
- **Website (for now):** teqli.teqpace.com
- **Formerly:** Moteq (renamed 17 Dec 2026 when the scope grew from a motion tool into a full design tool)

**Status:** early, before 0.1. The [editor](https://teqli.teqpace.com/editor/) draws, lays out and animates designs from scratch or from 113 templates, makes them react, and exports files that play live in web, Flutter, Android, iPhone and React Native apps, as well as video, GIF, Lottie, pictures and print-shop PDFs. Working together in real time is still to come: see the [roadmap](docs/07-roadmap.md). Start with the [guide](https://teqli.teqpace.com/docs/) or the [examples](https://teqli.teqpace.com/examples/).

## Try it

You need Rust (with the `wasm32-unknown-unknown` target) and Python 3 for a local web server.

```bash
scripts/build-web.sh
python3 -m http.server 8787
```

Open <http://localhost:8787/demos/web/> for the **curious blob** (personality sliders live) and the
**shy Delete button** (try to press it, then type DELETE).

Flutter (Android, plus host tests):

```bash
scripts/build-flutter.sh
cd demos/flutter && flutter run --release
TEQLI_LIB=$PWD/../../target/release/libteqli.dylib flutter test
```

Core tests: `cargo test`. A pointer chasing the shy button: `cargo run -p teqli-core --example chase`.

The editor: `cd editor && pnpm install && pnpm dev` ([more](editor/README.md)).

## Repo layout

| Path | What |
|---|---|
| [core/](core/) | `teqli-core` (Rust): `.teq` v0 document model, springs, behaviors, personality |
| [bindings/ffi/](bindings/ffi/) | One plain C ABI ([teqli.h](bindings/ffi/include/teqli.h)) used by every player |
| [bindings/flutter/](bindings/flutter/) | `teqli`: the Flutter package (Android) |
| [bindings/android/](bindings/android/) | `com.teqpace:teqli`: Jetpack Compose |
| [bindings/swift/](bindings/swift/) | `Teqli`: SwiftUI, UIKit and AppKit |
| [bindings/react-native/](bindings/react-native/) | `@teqpace/teqli-react-native`: the web player in a WebView |
| [bindings/web/](bindings/web/) | `@teqpace/teqli`: web runtime and the `<teqli-player>` element |
| [editor/](editor/) | The editor, Svelte + TypeScript (MPL-2.0) |
| [desktop/](desktop/) | The editor as a Mac, Windows and Linux app, Tauri (MPL-2.0) |
| [render/](render/), [bindings/render/](bindings/render/) | PNG, JPG, PDF, print, Lottie and list export, Rust to WebAssembly |
| [plugins/](plugins/) | The editor plugins that come with Teqli, and the Figma exporter |
| [cli/](cli/) | `teqli validate`, `build`, `render` and `merge` for scripts and build servers |
| [mcp/](mcp/) | The Teqli connector for Claude: make, change, see and export designs from a chat (MPL-2.0) |
| [site/](site/), [docs/guide/](docs/guide/) | The website and its guide, put together by `scripts/build-site.sh` |
| [spec/](spec/) | `.teq` v0 JSON Schema and notes (CC-BY-4.0) |
| [examples/](examples/) | Fifteen `.teq.json` files to open and take apart (CC0) |
| [demos/web/](demos/web/) | Browser demos, no build tools: the `.wasm` is loaded directly |
| [demos/flutter/](demos/flutter/) | Flutter test app through `dart:ffi`, with an fps / µs-per-frame readout |

## Docs

| Doc | What's in it |
|---|---|
| [PLAN.md](PLAN.md) | The master plan: vision, scope, phases, team, first steps. Start here. |
| [docs/01-vision-and-positioning.md](docs/01-vision-and-positioning.md) | Why Teqli exists, who it's for, how it compares to Figma, Canva, Photoshop, CorelDraw, Rive and Lottie |
| [docs/02-product-spec.md](docs/02-product-spec.md) | Board types, the three modes (Design, Animate, Behave), the full feature list by area |
| [docs/03-behavior-and-personality.md](docs/03-behavior-and-personality.md) | Rigs, behaviors, personality sliders, triggers and responses: the "alive" system |
| [docs/04-architecture.md](docs/04-architecture.md) | Rust core, renderer, editor, desktop and web shells, runtimes, repo layout |
| [docs/05-teq-format.md](docs/05-teq-format.md) | The `.teq` file format spec outline |
| [docs/06-teqons-integration.md](docs/06-teqons-integration.md) | How Teqons live inside Teqli |
| [docs/07-roadmap.md](docs/07-roadmap.md) | Phases, gates, milestones, what's in and out of each release |
| [docs/08-name-and-brand.md](docs/08-name-and-brand.md) | Name decision, availability checks, domains, brand basics |
| [docs/09-licensing-and-funding.md](docs/09-licensing-and-funding.md) | Licences, how Teqli makes money while staying fully open |
| [docs/10-risks-and-decisions.md](docs/10-risks-and-decisions.md) | Risks, mitigations, open decisions |
| [docs/11-demos.md](docs/11-demos.md) | Demo ideas, starting with the shy Delete button |
| [docs/archive/](docs/archive/) | The original Moteq plan and README, kept for history |
