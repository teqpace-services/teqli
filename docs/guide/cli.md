# The command line

`teqli` checks, builds and renders `.teq` files in scripts and on build servers. It needs Node 20 or newer. It isn't on npm
yet, so for now it runs from the repository:

```bash
git clone https://github.com/teqpace-services/teqli
cd teqli && scripts/build-web.sh && scripts/build-render.sh
node cli/teqli.js validate examples/*.teq.json
```

## validate

Checks files with the engine that plays them, and exits with 1 if any is wrong.

## build

```bash
node cli/teqli.js build button.teq.json -o app/button.teq.json
```

Makes a smaller file for apps. Editor-only data and unused pictures are left out, so keep the original for editing.
`--page folder` makes a web page that plays the design.

## render

```bash
node cli/teqli.js render button.teq.json -o button.png --scale 3
```

Makes a `.png`, `.jpg`, `.pdf` or `.svg`, by the name you give.

| Option | What it does |
| --- | --- |
| `--scale 2` | Pixels per board unit, for PNG and JPG |
| `--quality 90` | JPG quality |
| `--at 0.8` | How it looks after this many seconds |
| `--timeline intro` | Show that timeline at `--at` |
| `--input confirmed=true` | Set an app input first. Repeat for more |

The same file and options always give the same picture, so renders can be compared in tests.
