# teqli

Check, build and render `.teq` files, for scripts and build servers. Needs Node 20 or newer, nothing else.

```bash
npx @teqpace/teqli-cli validate button.teq.json
```

```bash
npx @teqpace/teqli-cli render button.teq.json -o button.png --scale 3
```

| Command | What it does |
| --- | --- |
| `validate <file…>` | Checks files with the engine that plays them. Exits with 1 if any is wrong. |
| `build <file> -o out.teq.json` | Leaves out editor-only data and unused pictures. |
| `build <file> --page folder` | A web page that plays the design. |
| `render <file> -o out.png` | PNG, JPG, PDF or SVG, by the name you give. |

`render` shows the design as drawn. `--at 0.8` shows it after 0.8 seconds, `--timeline intro --at 0.8` shows a
moment of one timeline, and `--input confirmed=true` sets an app input first. The same file and options always
give the same picture.

Text uses the document's own fonts, or Inter (SIL Open Font License), which comes with the tool.
