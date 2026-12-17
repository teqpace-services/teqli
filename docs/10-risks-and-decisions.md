# 10 · Risks and decisions

## Risks

| Risk | Impact | Mitigation |
|---|---|---|
| Scope: five tools in one | Never ships; team burns out | Phase gates; "add a board type or mode, never a new product"; Simple mode hides complexity; plugins for niche features |
| Motion doesn't feel alive | Core promise fails | Phase 0 proves it before editor work; tune presets with real designers |
| Low-end Android performance | Apps reject the runtime | Sleep when settled; per-frame budget; benchmark from week 1 |
| Frames differ across platforms | Trust breaks | One Rust core, fixed timestep, golden-frame CI |
| Text rendering errors (diacritics, RTL) | Unusable for Nigerian and global users | Proper shaping from Phase 1; test files in Yoruba, Igbo, Hausa, Arabic |
| Print output wrong (colours, bleed) | Lost trust with print shops | Phase 3 gate is real print jobs; ICC-managed CMYK |
| Big players copy the alive idea | Less room | Lead on open source, personality model, community, Flutter-first |
| Small team, huge surface | Slow progress | Web + Flutter only in 0.1; invite contributors for Compose/SwiftUI and templates |
| Accessibility complaints | Adoption blocked | Reduce-motion by default; warnings when a control relies on motion |
| Name / domain conflicts | Rebrand cost | Claim packages and handles now; trademark search before public launch |

## Decisions made

| Date | Decision |
|---|---|
| 17 Dec 2026 | Start as Moteq (motion-only), open source, `.teq` format |
| 17 Dec 2026 | Expand to a full design tool (Figma/Canva/Photoshop/CorelDraw/Rive features) in one engine |
| 17 Dec 2026 | Rename to Teqli; folder renamed from `moteq` to `teqli` |
| 17 Dec 2026 | Website at teqli.teqpace.com for now |
| 17 Dec 2026 | Teqons built in as a first-class node type |
| 17 Dec 2026 | Stack carried over from the Moteq plan: Rust core, Vello renderer, Svelte editor, Tauri desktop |
| 17 Dec 2026 | Public repo from day one, under the Teqpace org (not a separate `teqli` org) |
| 17 Dec 2026 | Phase 0 is built solo (with Claude); revisit adding contributors at the Phase 0 gate |
| 17 Dec 2026 | Phase 0 bindings use one plain C ABI (`bindings/ffi`) for both WASM and Flutter (`dart:ffi`) instead of wasm-bindgen and flutter_rust_bridge: no code generators, one surface to test. Revisit in Phase 1 |

## Open decisions

- Renderer on mobile: Vello everywhere, or native canvases
- How much AI help, and when (not core before 1.0)
- Relationship with Qutta: separate product, or Qutta uses Teqli's engine for graphics
- Buy teqli.com later, or settle on teqli.app
