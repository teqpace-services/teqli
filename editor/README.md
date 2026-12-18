# Teqli editor

Draw shapes and text, give them a personality and reactions, press Play, and export a `.teq` file that
runs the same way in a web page or a Flutter app. Svelte 5 + TypeScript. Licence: MPL-2.0.

```bash
../scripts/build-web.sh   # once, builds the engine
pnpm install
pnpm dev                  # open the address it prints
pnpm check && pnpm test   # types and document logic
pnpm e2e                  # the gate test, in headless Chrome
```

| File | What |
|---|---|
| `src/lib/model.ts` | The document and every change to it. No screen needed, so it's where the unit tests are |
| `src/lib/editor.svelte.ts` | Open document, selection, undo, autosave in the browser |
| `src/lib/Stage.svelte` | Canvas: draw, select, move, snap, resize, turn, zoom |
| `src/lib/DesignPanel.svelte`, `BehavePanel.svelte` | The two side panels |
| `src/lib/Play.svelte` | Live play, using `<teqli-player>` from `bindings/web` |
| `tests/clip.mjs` | Renders the 20-second demo clip (needs ffmpeg) |

Keys: V R O T tools, Ctrl/Cmd+Enter play, Space-drag or scroll to pan, Ctrl/Cmd+scroll to zoom, `[` `]` order,
Shift keeps proportions, Alt turns snapping off.
