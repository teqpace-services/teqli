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

Makes a `.png`, `.jpg`, `.pdf`, `.svg`, `.mp4`, `.webm`, `.gif`, `.lottie` or Lottie `.json`, by the name you give.

| Option | What it does |
| --- | --- |
| `--scale 2` | Pixels per board unit, for PNG and JPG |
| `--quality 90` | JPG quality |
| `--at 0.8` | How it looks after this many seconds |
| `--timeline intro` | Show that timeline at `--at` |
| `--input confirmed=true` | Set an app input first. Repeat for more |
| `--print` | A PDF for a print shop, with CMYK inks, bleed and crop marks |
| `--width 90`, `--bleed 3` | The printed width and the bleed, in millimetres, if the design doesn't say |
| `--no-marks`, `--flat` | Without crop marks; as PDF/X-1a |

The same file and options always give the same picture, so renders can be compared in tests.

## merge

```bash
node cli/teqli.js merge badge.teq.json guests.csv -o badges --kind pdf
```

Makes one file for each row of a table. Columns fill `{{Name}}` in the design's texts. `--kind` is `png`, `jpg`, `pdf`, `svg` or
`teq`, and `--print` makes print-shop PDFs.

## diff, and merge for Git

```bash
node cli/teqli.js diff old.teq.json new.teq.json
```

Says what changed between two versions of a design, one line each: `+` added, `-` taken out, `~` changed.

```bash
node cli/teqli.js merge base.teq.json ours.teq.json theirs.teq.json -o joined.teq.json
```

Joins two people's work, given the version both started from. What only one side changed is taken. Where both changed the
same thing, ours stays, the clash is listed, and it ends with 1. Without `-o` it writes into `ours`. In the repository,
`cli/vcs.js` is made by `pnpm build:vcs` in `editor/`. See [History](history.html#two-people-one-design-in-git) for letting Git
use both.

## report

```bash
node cli/teqli.js report origin/main -o pictures
```

For a pull request: every `.teq.json` changed since that commit, with what changed in words, and pictures before and after,
in `pictures/report.md`. Teqli's own repository runs it on each pull request that changes a design
([designs.yml](https://github.com/teqpace-services/teqli/blob/main/.github/workflows/designs.yml)) and writes the list on
the pull request, with the pictures to download. Copy that file to do the same in yours.
