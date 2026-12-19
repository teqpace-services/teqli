# Teqli for desktop

The web editor in its own window, with real Open, Save and Save as. Built with Tauri 2, so it uses the web view
that comes with the system.

Needs Rust, Node and pnpm. Build the engine first (`scripts/build-web.sh` and `scripts/build-render.sh`), then:

```bash
pnpm install && pnpm tauri build
```

The page can only use the few commands in [`src-tauri/src/main.rs`](src-tauri/src/main.rs), and can only save to
files picked in a dialog. `cargo run --features smoke,tauri/custom-protocol` in `src-tauri` checks the editor in a
hidden window and quits.

The **Desktop apps** workflow builds macOS, Windows and Linux versions. They aren't signed yet.

Licence: MPL-2.0, like the editor.
