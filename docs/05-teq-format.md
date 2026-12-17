# 05 · The `.teq` format

A `.teq` file is a zip container holding the document as data (nodes, rigs, behaviors, timelines, parameters), not baked frames. The spec is public and versioned from day one, in its own repo under CC-BY-4.0, so any tool can read and write `.teq`.

## Layout

```
poster.teq
├── manifest.json        # formatVersion, app version, pages, boards, entry board, inputs
├── document/
│   ├── pages.json       # pages and board list
│   ├── boards/<id>.json # node tree per board
│   ├── components.json  # component definitions and variants
│   ├── tokens.json      # colours, type, spacing, modes
│   └── brand.json       # brand kit (optional)
├── motion/
│   ├── timelines.json   # clips and keyframe tracks
│   ├── states.json      # state graphs
│   └── behaviors.json   # rigs, behaviors, personality, triggers → responses
├── assets/              # images, fonts (subset), SVG sources, Teqon references
└── thumbs/cover.png     # preview
```

## Node (simplified)

```json
{
  "id": "n_7Fq2",
  "type": "path | rect | ellipse | text | image | group | frame | instance | teqon",
  "name": "Delete button",
  "look": { "transform": {}, "fills": [], "strokes": [], "effects": [], "layout": {} },
  "motion": { "tracks": [] },
  "behavior": { "rig": {}, "behaviors": [], "personality": {}, "rules": [] },
  "children": []
}
```

## Rules

- **Two encodings.** JSON while authoring (Git-friendly diffs). Optional compact binary (FlatBuffers) for shipping, roughly 5–10× smaller. `teqli build` converts.
- **Versioning.** `formatVersion` follows semver. Runtimes read any older minor version and ignore unknown fields.
- **Stable IDs** on every node, component, state and input, so code and collaboration can reference them.
- **Determinism.** Same file + same inputs + same time steps = same frames everywhere.
- **Fonts** are subset and embedded on export (respecting licences); Google Fonts referenced by name while authoring.
- **Teqons** are stored as references (`teqon:wallet`, style, weight, colours) and resolved from the bundled Teqons set, with the SVG embedded on export so files work offline.
- **Colour** stored in sRGB by default; Print boards store CMYK/spot values alongside, plus the ICC profile.

## Runtime-only subset

Apps that only play animated assets can load a "player" build that strips print data, editor metadata and unused boards. `teqli build --player` produces it.

## Compatibility promise

From 1.0, any file saved by Teqli 1.x opens in every later 1.x editor and runtime.
