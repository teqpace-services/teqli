# Teqli editor

Draw shapes and text, give them a personality and reactions, press Play, and export a `.teq` file that
runs the same way in a web page or a Flutter app. Svelte 5 + TypeScript. Licence: MPL-2.0.

```bash
../scripts/build-web.sh && ../scripts/build-render.sh   # once, builds the engine and the PDF maker
pnpm install
pnpm dev                  # open the address it prints
pnpm check && pnpm test   # types and document logic
pnpm e2e                  # the gate test and every feature, in headless Chrome
```

| File | What |
|---|---|
| `src/lib/model.ts` | The document and every change to it. No screen needed, so it's where the unit tests are |
| `src/lib/compose.ts` | Groups, frames, auto-layout and components, worked out into plain nodes |
| `src/lib/paths.ts`, `svg-import.ts` | Points, combining shapes, SVG import |
| `src/lib/animate.ts`, `TimelineDock.svelte` | Keys and timelines |
| `src/lib/teqons.ts` | Icons, drawn from `vendor/teqons` |
| `src/lib/editor.svelte.ts` | Open document, selection, undo, autosave in the browser |
| `src/lib/Stage.svelte` | Canvas: draw, select, move, snap, resize, turn, zoom |
| `src/lib/DesignPanel.svelte`, `BehavePanel.svelte` | The two side panels |
| `src/lib/Play.svelte` | Live play, using `<teqli-player>` from `bindings/web` |
| `tests/clip.mjs` | Renders the 20-second demo clip (needs ffmpeg) |

Keys are in the [guide](../docs/guide/draw.md). Also: Space-drag or scroll to pan, Ctrl/Cmd+scroll to zoom,
Shift keeps proportions, Alt turns snapping off.
