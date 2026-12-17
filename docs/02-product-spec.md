# 02 · Product spec

## Building blocks

- **Project** → one `.teq` file
- **Pages** → group boards
- **Boards** → a frame with a type (see below), like an artboard
- **Nodes** → everything on a board: shapes, paths, text, images, groups, frames, component instances, Teqons

Every node has three parts:

| Part | What it holds | Edited in |
|---|---|---|
| Look | Geometry, fills, strokes, effects, text style, image adjustments, layout rules | Design mode |
| Motion | Keyframed tracks on any property, easing curves | Animate mode |
| Behavior | States, rig, behaviors, personality, triggers → responses | Behave mode |

## Board types

The type only sets defaults and which panels show. Any board can use any feature.

| Board type | Feels like | Defaults |
|---|---|---|
| App screen | Figma | Device frame (phone/tablet/desktop), auto-layout on, constraints, safe areas, 8pt grid |
| Component | Figma / Rive | Variants panel, inputs panel, states, runtime preview |
| Graphic | Canva | Template picker, brand kit, preset sizes (Instagram, WhatsApp status, flyer, banner), one-click resize, Simple mode |
| Print | CorelDraw | Paper sizes (A4, A3, A5, business card, roll-up banner), CMYK, bleed, safe zone, crop marks, PDF/X export |
| Animated asset | Rive / Lottie | Timeline and Behave panels open, input panel, runtime preview, export to `.teq` / video / dotLottie |

## The three modes

**Design.** Draw, lay out, style, edit images, place Teqons.
**Animate.** Timeline with keyframes, easing editor, onion skin, loop regions.
**Behave.** States, rigs, behaviors, personality sliders, and a simple "When ___ then ___" builder. See [03-behavior-and-personality.md](03-behavior-and-personality.md).

## Simple mode and Pro mode

- **Simple:** templates, text, images, Teqons, colours, brand kit, a handful of "make it alive" presets (bounce in, shy, playful, breathing). No timeline, no rigs.
- **Pro:** everything.

Users can switch any time; the file doesn't change.

## Feature list by area

Phase in brackets: P1 = Teqli 0.1, P2, P3, P4 = 1.0.

### Canvas and layout
- Infinite canvas, pan/zoom, rulers, guides, smart guides, snapping [P1]
- Frames, groups, nesting, layer panel with search [P1]
- Auto-layout (stack, wrap, gap, padding, alignment), constraints, min/max sizes [P1]
- Grids: column, row, baseline [P1]
- Components with variants and instance overrides [P1]
- Design tokens: colours, type, spacing, radii; light/dark modes [P2]
- Shared libraries across files [P4]

### Vector (CorelDraw/Illustrator side)
- Rectangle, ellipse, polygon, star, line, arrow [P1]
- Pen tool, node editing (corner/smooth/symmetric), path simplify [P1]
- Boolean operations: union, subtract, intersect, exclude [P1]
- Gradients: linear, radial, angular [P1]; mesh gradients [P3]
- Stroke options: dashes, caps, joins, variable width [P2]
- Shape blend / interpolation between shapes [P3]

### Text
- Text boxes, auto-width/height, rich text spans, OpenType features [P1]
- Google Fonts + local fonts, font subsetting on export [P1]
- Text on path, text effects (outline, shadow, curve) [P2]
- Right-to-left and complex scripts via HarfBuzz-class shaping (Arabic, Hausa Ajami, Yoruba diacritics must render correctly) [P1 for diacritics, P2 for RTL]

### Image (Photoshop side, kept small)
- Import PNG/JPG/WebP/SVG/HEIC, crop, flip, rotate [P1]
- Masks (vector and image), clipping [P2]
- Blend modes [P2]
- Non-destructive adjustments: brightness, contrast, exposure, saturation, hue, curves, levels [P3]
- Filters: blur, sharpen, noise, duotone (Teqons style), grain [P3]
- Background removal (on-device model) [P3]

### Templates and brand (Canva side)
- Template gallery by size and category (business, church, events, birthdays, social) [P2]
- Brand kit: logos, colours, fonts, Teqon colours [P2]
- One-click resize to other sizes, with auto-layout keeping things sensible [P2]
- Data merge: one template + CSV → many designs (e.g. 200 name badges) [P3]

### Print (CorelDraw side)
- CMYK document colour, spot colours, ICC profiles [P3]
- Bleed, safe zone, crop and registration marks [P3]
- PDF/X-1a and PDF/X-4 export, 300 dpi raster check, overprint preview [P3]

### Motion and behavior
- Timeline, keyframes, easing editor [P1]
- State graph (3–5 states in P1, unlimited later) [P1]
- Rigs, behaviors, personality [P1]
- Inputs and data binding [P1]
- Moods [P4]
- Scripting (sandboxed) [P4+]

### Teqons
- Built-in icon panel with search across 982 icons [P1]
- Live recolour from brand/tokens; styles line, mono, soft3d; tile; weights; corners [P1]
- Behavior presets per icon (e.g. bell rings on new data, heart pops on like) [P2]
See [06-teqons-integration.md](06-teqons-integration.md).

### Collaboration
- Version history (local, Git-friendly) [P1]
- Share link to a web preview [P2]
- Comments [P4]
- Real-time multiplayer [P4]

### Import and export
- Import: SVG, PNG/JPG, PDF (pages as vectors) [P1]; Figma file import (via REST API) [P3]; Lottie JSON import [P3]
- Export: `.teq`, PNG, JPG, SVG, PDF [P1]; MP4/WebM/GIF video [P2]; print PDF/X [P3]; dotLottie (baked motion) [P3]
- Code snippets for simple transitions: Flutter, Compose, SwiftUI, CSS [P2]

### Runtimes
- Web (WASM) and Flutter [P1]; Jetpack Compose and SwiftUI [P2]; React Native wrapper [P4]

### Platform
- Desktop: macOS, Windows, Linux (Tauri) [P1]
- Web app: same build in the browser [P1]
- Tablet (iPad/Android) editing [later; not planned before 1.0]

### Accessibility
- Reduce-motion respected by every runtime by default
- Contrast checker in Design mode [P2]
- Keyboard-first editor shortcuts; screen-reader labels on editor UI [P1]

## Ten-minute test (Phase 1 success)

A designer, starting from a new file:
1. Draws a button and a simple mascot, adds a Teqon to the button
2. Gives the mascot the "curious" personality and the button a press reaction
3. Exports `.teq`
4. Drops it into a Flutter app and a web page using the docs
5. Sees both react to touch/cursor

Done in under 10 minutes = Phase 1 passes.
