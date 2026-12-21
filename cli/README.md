# teqli

Check, build and render `.teq` files, for scripts and build servers. Needs Node 20 or newer.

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
| `render <file> -o out.png` | PNG, JPG, PDF, SVG, MP4, WebM, GIF or Lottie, by the name you give. Films need ffmpeg. |
| `render <file> -o out.pdf --print` | A PDF for a print shop: CMYK inks, bleed and crop marks. |
| `merge <file> <table.csv> -o folder` | One file for each row of a table. |
| `diff <old> <new>` | What changed between two versions, in words. |
| `merge <base> <ours> <theirs>` | Joins two people's work on one design. Git can use it to merge `.teq` files. |
| `report <base> -o folder` | For a pull request: each changed design, what changed, and pictures before and after. |

`render` shows the design as drawn. `--at 0.8` shows it after 0.8 seconds, `--timeline intro --at 0.8` shows a
moment of one timeline, and `--input confirmed=true` sets an app input first. The same file and options always
give the same picture.

To let Git use `diff` and `merge`: `git config diff.teqli.command "teqli diff"`,
`git config merge.teqli.driver "teqli merge %O %A %B %P"`, and `*.teq.json diff=teqli merge=teqli` in `.gitattributes`.

Text uses the document's own fonts, or Inter (SIL Open Font License), which comes with the tool.
