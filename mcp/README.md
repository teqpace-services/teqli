# Teqli connector for Claude

Use Teqli from a chat with Claude, the way Canva can be used. Ask for "a flyer for Sunday's harvest service, with
the title bouncing in" and Claude picks a template, writes your words into it, looks at the result, fixes what's
off and hands you the file, a print PDF or a link that plays it.

It is an [MCP](https://modelcontextprotocol.io) server that runs on your own computer. Designs are `.teq.json`
files on your disk, in `~/Documents/Teqli` unless you say otherwise. They stay there until you ask for a link: then
that one design is put in your Teqli account, which gives it a short link.

## What Claude can do with it

| Tool | What it does |
| --- | --- |
| `teqli_catalog` | Searches the 113 templates, sizes, palettes, life presets, personalities, library elements and the 986 Teqons |
| `teqli_create` | A new design from a template (with your words, palette and size) or a blank board |
| `teqli_read` | The layers of a design, with ids, places, words and colours |
| `teqli_edit` | Changes, all or nothing: move and restyle layers, add shapes, text, icons, pictures, library elements and screens, bring layers to life, change shared colours or the palette, resize the board |
| `teqli_join` | Puts designs you already have into one project, each as a screen, so they open from one link |
| `teqli_look` | A picture of the design, or of a moment of its life |
| `teqli_export` | PNG, JPG, SVG, PDF, print PDF (CMYK, bleed, crop marks), MP4, WebM, GIF, Lottie, an app file or a web page |
| `teqli_open` | Opens it in the editor, or on the page that plays it, without sending it anywhere |

An app, a game or a campaign belongs in one project: pages of screens in one file, with one link that opens them all in
the editor. Claude can add, copy, rename, move, remove and link screens with `teqli_edit`, and every tool takes `screen`
to work on one of them. The play page starts at the first screen and follows its links.

Every change is checked by the engine that plays the file before it is saved, so a change that would break a design
is refused and the file stays as it was. After each change Claude gets a picture, so it can see its own work.

Where Claude can show apps in the chat (claude.ai and the Claude desktop app), designs appear there too, moving,
with **Try it live** and **Open in the editor** buttons. The chat can't run Teqli's engine, so what moves there is
a short film the connector draws; the live page reacts for real.

## Links

Ask for a link and your browser opens once, to sign you in and ask if Claude may use your account. The link opens for
you and the people you invite. Say so if anyone who has it may look, comment or edit. Your sign-in is kept in `~/.teqli`,
which only you can read. To take it away, open **Your account** in the editor and choose **Sign out everywhere else**.

## Add it to Claude

You need Node 20 or newer and this repository. Build the part it shares with the editor first:

```bash
cd editor && pnpm install && pnpm build:agent
```

**Claude Code:**

```bash
claude mcp add --scope user teqli -- node /path/to/teqli/mcp/server.js
```

**Claude desktop app:** Settings, Developer, Edit Config, and add to `mcpServers` in `claude_desktop_config.json`:

```json
"teqli": {
  "command": "/full/path/to/node",
  "args": ["/path/to/teqli/mcp/server.js"],
  "env": { "PATH": "/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin" }
}
```

The app doesn't read your shell's settings, so give node's full path (`which node` prints it) and a `PATH` that
finds ffmpeg, which video exports need. Then quit and reopen Claude. To keep designs somewhere else, add
`"TEQLI_HOME": "/some/folder"` to `env`.

## Changing it

- `server.js`: the tools and the MCP messages, in plain Node with nothing to install.
- `kit.js`: built from [editor/src/lib/agent.ts](../editor/src/lib/agent.ts) by `pnpm build:agent` in `editor/`. It is the
  editor's own templates, presets, icons and elements, so the connector makes exactly what the editor makes. Build
  it again after changing the editor.
- `view.html`: what shows in the chat.
- Pictures and exports use the runtimes in [bindings/](../bindings/) and the [CLI](../cli/).

`npm test` here runs every tool the way Claude would. It also writes `test/sample.json`: serve the repository and open
`mcp/test/host.html` to see the chat view with it.

`node server.js --check` makes, changes and draws a design without Claude, to see that it works on a computer.

MPL-2.0, as it carries the editor's code.
