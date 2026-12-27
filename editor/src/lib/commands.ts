// Everything the editor can do, by name. The right-click menu and the box that
// finds anything both read from here.
import { asks } from "./asks.svelte";
import { claude } from "./claude";
import { editor } from "./editor.svelte";
import type { IconName } from "./Icon.svelte";
import { alike, type Same, SAME } from "./alike";
import { outermost } from "./compose";
import { type Align, holds, withParts } from "./model";
import { TOOLS } from "./tools";
import type { Tool } from "./editor.svelte";
import { history } from "./history.svelte";
import { panels } from "./panels.svelte";
import { ALIVE, enliven } from "./alive";
import { SIZES, size } from "./size.svelte";

export interface Command { id: string; name: string; group: string; icon?: IconName; keys?: string; words?: string; pro?: boolean; when?: () => boolean; run: () => unknown }
/** What only the app itself can do. */
export interface App {
  fit(): void; zoomTo(): void; zoomBy(k: number): void; zoomFull(): void; copy(): void;
  save(): void; open(): void; blank(): void; copyAs(kind: "png" | "svg"): void; inspect(): void; saveOut(): void;
  dialog(d: "export" | "video" | "print" | "merge" | "code" | "share" | "plugins" | "words" | "names"): void;
  addPicture(): void; picture(type: "png" | "jpg"): void; svg(): void; pdf(): void; teq(): void; style(): void;
}

const some = () => editor.selected.length > 0;
const many = () => editor.selected.length > 1;
const holder = () => editor.selected.some((n) => holds(n) && !n.instance && !n.component);
/** They come in one after the other. */
function oneByOne() {
  const p = ALIVE.find((a) => a.id === "slide-up")!, tops = outermost(editor.doc, editor.selection).map((x) => x.id);
  editor.change((d) => tops.forEach((id, i) => enliven(d, id, p, i)));
  editor.say("They come in one after the other. Press Play to see it.");
}
const show = (id: typeof editor.drawer) => { editor.bare = false; editor.drawer = id; panels.fold("drawer", false); };
const pickAlike = (how: Same) => { const n = editor.one!, ids = alike(editor.doc, n, how); editor.inside = ""; editor.select(ids); editor.say(ids.length > 1 ? `${ids.length} layers have ${SAME[how][0]}.` : `Nothing else has ${SAME[how][0]}.`); };
const fitting = () => (Object.keys(SAME) as Same[]).filter((how) => editor.one && SAME[how][1](editor.one, editor.one));
const masked = () => withParts(editor.doc, editor.selection).some((p) => p.mask || editor.doc.nodes!.some((x) => x.mask === p.id));

export function commands(app: App): Command[] {
  const c = (group: string) => (id: string, name: string, run: () => unknown, more: Partial<Command> = {}): Command => ({ id, name, group, run, ...more });
  const layer = c("Layer"), arrange = c("Arrange"), view = c("View"), file = c("File"), draw = c("Draw");
  const line = (how: Align, name: string) => arrange(how, name, () => editor.align(how), { icon: how, when: some });
  return [
    layer("ask", "Comment for Claude", () => (editor.selection.length ? asks.picked() : asks.on || asks.turn()), { icon: "comment", keys: "C", when: () => claude, words: "ask tell feedback fix change note chat" }),
    layer("copy", "Copy", app.copy, { icon: "copy", keys: "mod C", when: some }),
    layer("paste", "Paste", () => editor.paste(), { icon: "paste", keys: "mod V" }),
    layer("duplicate", "Duplicate", editor.duplicate, { icon: "copy", keys: "mod D", when: some, words: "repeat again" }),
    layer("copy-style", "Copy style", () => editor.copyStyle(), { icon: "style", keys: "mod alt C", when: some, words: "properties look format painter" }),
    layer("paste-style", "Paste style", () => editor.pasteStyle(), { icon: "style", keys: "mod alt V", when: some, words: "properties look format painter" }),
    layer("copy-png", "Copy as a picture", () => app.copyAs("png"), { icon: "image", keys: "mod shift C", when: some, words: "png clipboard slack paste" }),
    layer("inspect", "Values and code", () => app.inspect(), { icon: "code", when: () => !!editor.one, words: "inspect developer css swiftui compose flutter handoff copy as code" }),
    layer("copy-svg", "Copy as SVG", () => app.copyAs("svg"), { icon: "path", when: some, words: "vector clipboard code" }),
    layer("export-this", "Export what's selected", app.saveOut, { icon: "download", when: some, words: "png save layer selection picture" }),
    layer("hide", "Hide or show", () => editor.toggleHidden(), { icon: "eye", keys: "mod shift H", when: some, words: "visible visibility" }),
    layer("lock", "Lock or unlock", () => editor.toggleLock(), { icon: "lock", keys: "mod shift L", when: some }),
    layer("remove", "Delete", editor.remove, { icon: "trash", keys: "⌫", when: some, words: "remove" }),
    layer("group", "Group", () => editor.group("group"), { icon: "group", keys: "mod G", when: some }),
    layer("ungroup", "Ungroup", () => editor.ungroup(), { icon: "ungroup", keys: "mod shift G", when: holder }),
    layer("frame", "Put in a frame", () => editor.group("frame"), { icon: "frame", when: some, pro: true }),
    layer("layout", "Auto-layout", () => editor.addLayout(), { icon: "layout", keys: "shift A", when: some, pro: true, words: "flex stack row column" }),
    layer("component", "Make component", () => editor.makeComponent(), { icon: "component", when: () => !!editor.one && !editor.one.component && !editor.one.instance, pro: true, words: "symbol reusable" }),
    layer("detach", "Detach from its component", () => editor.detach(), { icon: "detach", when: () => !!editor.one?.instance, pro: true }),
    layer("apart", "Take apart into layers", () => editor.takeApart(), { icon: "detach", when: () => !!editor.one?.element, pro: true, words: "detach element parts" }),
    layer("mask", "Mask with the front one", () => editor.mask(), { icon: "mask", when: many, pro: true, words: "clip crop" }),
    layer("unmask", "Remove mask", () => editor.unmask(), { icon: "unmask", when: masked, pro: true }),
    layer("points", "Edit points", () => editor.editPoints(editor.selection[0]), { icon: "points", when: () => ["rect", "ellipse", "path"].includes(editor.one?.type ?? ""), pro: true, words: "vector path nodes" }),
    ...(["unite", "subtract", "intersect", "exclude"] as const).map((how) => layer(how, { unite: "Unite shapes", subtract: "Subtract shapes", intersect: "Intersect shapes", exclude: "Exclude shapes" }[how], () => editor.combine(how), { icon: how, when: many, pro: true, words: "boolean combine" })),
    layer("each", "Bring them in one by one", oneByOne, { icon: "life", when: many, words: "stagger cascade enter" }),
    layer("all", "Select all", () => editor.selectAll(), { icon: "all", keys: "mod A" }),
    layer("alike", "Select what's alike…", () => (editor.menuAt = { x: innerWidth / 2 - 130, y: innerHeight / 3, under: [], items: [fitting().map((how) => ({ name: SAME[how][0].replace("the same", "The same"), icon: "all", run: () => pickAlike(how) }))] }), { icon: "all", when: () => !!editor.one && !editor.one.part, pro: true, words: "same similar matching fill font component" }),
    layer("names", "Rename layers…", () => app.dialog("names"), { icon: "text", when: many, pro: true, words: "batch bulk rename numbers" }),
    layer("words", "Find and replace words…", () => app.dialog("words"), { icon: "search", keys: "mod F", words: "search text swap" }),
    layer("undo", "Undo", editor.undo, { icon: "undo", keys: "mod Z", when: () => editor.canUndo }),
    layer("redo", "Redo", editor.redo, { icon: "redo", keys: "mod shift Z", when: () => editor.canRedo }),

    arrange("up", "Bring forward", () => editor.order("up"), { icon: "up", keys: "]", when: some }),
    arrange("top", "Bring to front", () => editor.order("top"), { icon: "up", keys: "shift ]", when: some }),
    arrange("down", "Send backward", () => editor.order("down"), { icon: "down", keys: "[", when: some }),
    arrange("bottom-most", "Send to back", () => editor.order("bottom"), { icon: "down", keys: "shift [", when: some }),
    line("left", "Align left"), line("center", "Align centre"), line("right", "Align right"), line("top", "Align top"), line("middle", "Align middle"), line("bottom", "Align bottom"),
    arrange("spread-x", "Even gaps, side to side", () => editor.distribute("x"), { icon: "spreadX", when: () => editor.selected.length > 2, words: "distribute horizontal spacing tidy" }),
    arrange("spread-y", "Even gaps, up and down", () => editor.distribute("y"), { icon: "spreadY", when: () => editor.selected.length > 2, words: "distribute vertical spacing tidy" }),

    ...(Object.entries(TOOLS) as [Tool, (typeof TOOLS)[Tool]][]).map(([t, [name, key, icon]]) => draw(`tool-${t}`, name, () => { editor.tool = t; editor.points = ""; }, { icon, keys: key, words: "tool draw", pro: !["select", "hand", "rect", "ellipse", "line", "text"].includes(t) })),

    view("play", "Play", () => (editor.playing = true), { icon: "play", keys: "mod ↵", words: "preview run" }),
    view("history", "History", () => history.open(), { icon: "history", keys: "mod alt H", words: "versions back earlier git compare restore" }),
    view("fit", "See the whole design", app.fit, { icon: "fit", keys: "shift 1", words: "zoom fit" }),
    view("zoom-to", "Zoom to what's selected", app.zoomTo, { icon: "search", keys: "shift 2", when: some }),
    view("zoom-full", "Zoom to 100%", app.zoomFull, { icon: "ratio", keys: "shift 0" }),
    view("in", "Zoom in", () => app.zoomBy(1.25), { icon: "zoomIn", keys: "mod +" }),
    view("out", "Zoom out", () => app.zoomBy(0.8), { icon: "zoomOut", keys: "mod −" }),
    view("bare", "Hide or show the panels", () => (editor.bare = !editor.bare), { icon: "focus", keys: "mod \\", words: "focus distraction minimise ui full" }),
    view("rulers", "Show or hide rulers", () => editor.showRulers(), { icon: "ratio", keys: "shift R", pro: true, words: "guides measure lines" }),
    view("lines", "Show or hide guides and columns", () => { editor.aids = !editor.aids; editor.say(editor.aids ? "Guides and columns are shown." : "Guides and columns are hidden."); }, { icon: "layout", keys: "shift G", pro: true, words: "grid layout lines" }),
    view("clear-guides", "Remove the guides", () => editor.change((d) => { delete d.board.guides; }), { icon: "trash", pro: true, when: () => !!editor.doc.board.guides, words: "clear ruler lines" }),
    view("animate", "Timeline: move things over time", () => { editor.bare = false; editor.animate(!editor.animating); panels.fold("time", false); }, { icon: "timeline", pro: true, words: "keyframes motion" }),
    view("mode", "Switch between Simple and Pro", () => editor.setSimple(!editor.simple), { icon: "sliders", words: "mode easy advanced" }),
    ...SIZES.map(([id, name]) => view(`size-${id}`, `Editor size: ${name}`, () => size.set(id), { icon: "size", when: () => size.now !== id, words: "size bigger smaller larger compact density interface ui zoom text buttons" })),
    view("reset", "Put panels back", () => panels.reset(), { icon: "undo", when: () => panels.changed, words: "reset layout default" }),
    view("templates", "Open Templates", () => show("templates"), { icon: "layout", keys: "alt 1" }),
    view("layers", "Open Layers", () => show("layers"), { icon: "group", pro: true, keys: "alt 2" }),
    view("insert", "Open Insert: pictures, icons, components", () => show("insert"), { icon: "plus", keys: "alt 3" }),
    view("style", "Open Style: colours, letters, logo", app.style, { icon: "style", keys: "alt 4", words: "brand design system tokens variables fonts theme" }),

    file("picture", "Add a picture…", app.addPicture, { icon: "image", words: "photo import svg" }),
    file("addscreen", "Add a screen", () => editor.addScreen(), { icon: "phone", words: "page artboard new frame" }), file("copyscreen", "Copy this screen", () => editor.copyScreen(), { icon: "copy", words: "duplicate page" }), file("addpage", "Add a page", () => editor.addPage(), { icon: "book", words: "screens" }),
  file("home", "Your projects", () => (editor.choosing = "projects"), { icon: "home", words: "start screen recent home all" }),
    file("new", "New project", app.blank, { icon: "file", words: "blank empty" }),
    file("template", "New from a template…", () => (editor.choosing = "templates"), { icon: "layout" }),
    file("open", "Open a file…", app.open, { icon: "open", keys: "mod O" }),
    file("save", "Save .teq file", app.save, { icon: "save", keys: "mod S" }),
    file("share", "Share a link…", () => app.dialog("share"), { icon: "share", words: "send url" }),
    file("png", "Export PNG picture", () => app.picture("png"), { icon: "image", words: "image download" }),
    file("jpg", "Export JPG picture", () => app.picture("jpg"), { icon: "image", words: "image download" }),
    file("svg", "Export SVG", app.svg, { icon: "download", words: "vector download" }),
    file("pdf", "Export PDF", app.pdf, { icon: "pdf", words: "download document" }),
    file("export-many", "Export many at once…", () => app.dialog("export"), { icon: "download", words: "zip all screens batch assets webp pages" }),
    file("print", "Export for a print shop…", () => app.dialog("print"), { icon: "print", words: "cmyk bleed pdf" }),
    file("video", "Export a video, GIF or Lottie…", () => app.dialog("video"), { icon: "video", words: "mp4 webm movie animation" }),
    file("merge", "Make one for each row of a list…", () => app.dialog("merge"), { icon: "list", words: "bulk mail merge csv certificates badges" }),
    file("code", "Code for developers…", () => app.dialog("code"), { icon: "code", words: "css swift kotlin flutter react embed" }),
  ];
}
export const usable = (c: Command) => (!c.pro || !editor.simple) && (!c.when || c.when());
