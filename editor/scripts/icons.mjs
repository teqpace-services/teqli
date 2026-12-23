// Makes src/lib/icon-art.ts: the few Teqons the editor itself uses, taken from the
// library in vendor/teqons, so the page doesn't load all of it to draw its buttons.
// Run `pnpm icons` after changing a name below or updating the library.
import { writeFileSync } from "node:fs";
import { icons } from "../vendor/teqons/icons.js";
import { renderTeqon } from "../vendor/teqons/render.js";

const LINE = {
  select: "cursor", line: "line-tool", hand: "hand", rect: "square", ellipse: "circle", text: "text", frame: "artboard", group: "group", ungroup: "ungroup", path: "path-nodes", pen: "pen-tool",
  image: "photo", teqon: "sticker", star: "star", polygon: "hexagon", arrow: "arrow-ne", component: "puzzle", instance: "diamond", detach: "link-break",
  layout: "layout-cards", free: "move", row: "layout-split-vertical", column: "layout-split-horizontal", points: "bezier", simplify: "broom",
  mask: "mask", unmask: "mask-off", unite: "union", subtract: "subtract", intersect: "intersect", exclude: "exclude",
  undo: "undo", redo: "redo", up: "arrow-up", down: "arrow-down", caret: "chevron-down", back: "chevron-left", next: "chevron-right", copy: "copy", cut: "scissors", paste: "clipboard", trash: "trash", plus: "plus", minus: "minus", more: "dots", close: "close", check: "check",
  eye: "eye", shut: "eye-off", lock: "lock", unlock: "unlock", play: "play", pause: "pause", file: "file-add", open: "folder-open", save: "save", download: "download", share: "link", code: "code", pdf: "pdf", print: "print", video: "clapperboard", list: "table", plug: "plug", book: "book-open", branch: "git-branch",
  history: "history", named: "bookmark", aside: "git-branch", over: "flip-horizontal", compare: "git-compare", merge: "git-merge",
  style: "paint-roller", search: "search", zoomIn: "search-plus", zoomOut: "search-minus", all: "selection", fold: "collapse-arrows", focus: "fullscreen", unfocus: "fullscreen-exit", fit: "expand-arrows", tidy: "refresh",
  gradient: "gradient", soft: "blend", follow: "palette", pick: "color-picker", drop: "magic-wand", crop: "crop", swap: "swap", flip: "flip-horizontal", ratio: "aspect-ratio",
  left: "align-objects-left", center: "align-h-center", right: "align-objects-right", top: "align-objects-top", middle: "align-v-center", bottom: "align-objects-bottom", spreadX: "distribute-h", spreadY: "distribute-v",
  textLeft: "align-left", textCenter: "align-center", textRight: "align-right", bold: "text-bold", pencil: "pencil",
  comment: "message", people: "people", user: "user", out: "logout", away: "cloud-off", flag: "flag", mail: "mail", key: "key", help: "help",
  life: "sparkle", timeline: "timer", home: "home", phone: "mobile", poster: "presentation", card: "id-card", button: "toggle-on", post: "grid-2x2", ruler: "ruler", sliders: "tune", sun: "sun", moon: "moon", device: "monitor-mobile", folder: "folder", site: "monitor", restore: "trash-restore", good: "check-circle", warn: "warn", menu: "menu", corners: "square", shadow: "layers", space: "distribute-h", motion: "activity", logo: "badge", element: "toggle-on", loader: "hourglass", screens: "cards", right: "arrow-right", size: "text-size",
};
const RAIL = { size: "text-size", templates: "layout-1", layers: "layers", insert: "shapes", style: "color-swatch", dark: "moon", light: "sun", device: "monitor-mobile" };

const inner = (svg) => svg.replace(/^[\s\S]*?<svg[^>]*>/, "").replace(/<\/svg>\s*$/, "").replace(/ {2,}/g, " ");
const draw = (name, style, a, b) => {
  if (!icons[name]) throw new Error(`Teqons has no "${name}"`);
  return inner(renderTeqon(icons[name], { style, primary: "#010203", secondary: "#040506", id: `ui-${name}-${style}` })).replace(/#010203/gi, a).replace(/#040506/gi, b);
};
const A = "currentColor", B = "var(--second, currentColor)";
const art = Object.fromEntries(Object.entries(LINE).map(([k, n]) => [k, draw(n, "line", A, B)]));
art.locked = draw("lock", "solid", A, B).replace(/stroke="#fff(fff)?"(?! stroke-width="1.75" stroke-linejoin="round"\/><\/mask>)/i, 'stroke="var(--hole, var(--dialog))"');
const rail = Object.fromEntries(Object.entries(RAIL).map(([k, n]) => [k, draw(n, "duo", A, "var(--accent)").replace(/#c4cad2/gi, A)]));
writeFileSync(new URL("../src/lib/icon-art.ts", import.meta.url), `// Made by scripts/icons.mjs from Teqons. Don't edit by hand.\nexport const ART = ${JSON.stringify(art, null, 1)} as const;\nexport const RAIL = ${JSON.stringify(rail, null, 1)} as const;\n`);
