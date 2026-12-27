<script lang="ts">
  import { onMount, untrack } from "svelte";
  import blob from "../../examples/mascot.teq.json?raw";
  import shy from "../../examples/shy-delete.teq.json?raw";
  import BringIn from "./lib/BringIn.svelte";
  import Account from "./lib/Account.svelte";
  import AccountDialog from "./lib/AccountDialog.svelte";
  import ClashDialog from "./lib/ClashDialog.svelte";
  import Compare from "./lib/Compare.svelte";
  import Face from "./lib/Face.svelte";
  import NotesPanel from "./lib/NotesPanel.svelte";
  import OlderDialog from "./lib/OlderDialog.svelte";
  import { online } from "./lib/online.svelte";
  import { chat } from "./lib/chat.svelte";
  import { claude } from "./lib/claude";
  import AskClaude from "./lib/AskClaude.svelte";
  import { asks } from "./lib/asks.svelte";
  import { linkHere, why } from "./lib/server";
  import { recent } from "./lib/recent";
  import Shut from "./lib/Shut.svelte";
  import Together from "./lib/Together.svelte";
  import Tour from "./lib/Tour.svelte";
  import { history } from "./lib/history.svelte";
  import HistoryPanel from "./lib/HistoryPanel.svelte";
  import Past from "./lib/Past.svelte";
  import LibraryPage from "./lib/LibraryPage.svelte";
  import StylePage from "./lib/StylePage.svelte";
  import NamePicker from "./lib/NamePicker.svelte";
  import { styler } from "./lib/styler.svelte";
  import CodeDialog from "./lib/CodeDialog.svelte";
  import DesignPanel from "./lib/DesignPanel.svelte";
  import InspectPanel from "./lib/InspectPanel.svelte";
  import VideoDialog from "./lib/VideoDialog.svelte";
  import Start from "./lib/Start.svelte";
  import TemplatesPanel from "./lib/TemplatesPanel.svelte";
  import LifePanel from "./lib/LifePanel.svelte";
  import Panel from "./lib/Panel.svelte";
  import { EDGE as EDGE1, FOOT as FOOT1, GAP as GAP1, type PanelId, panels, type Spot } from "./lib/panels.svelte";
  import { SIZES, size } from "./lib/size.svelte";
  import ColourPicker from "./lib/ColourPicker.svelte";
  import Overview from "./lib/Overview.svelte";
  import PhoneBar from "./lib/PhoneBar.svelte";
  import QuickBar from "./lib/QuickBar.svelte";
  import Thumb from "./lib/Thumb.svelte";
  import { editor, SIMPLE_TOOLS, type Tool } from "./lib/editor.svelte";
  import ExportDialog from "./lib/ExportDialog.svelte";
  import { clear, copyPicture, copyWords, only, picture, savePieces } from "./lib/out";
  import { documentSvg } from "../../bindings/web/player.js";
  import { desktop, exportTeq, openFile, pickFiles, savePdf, savePicture, saveSvg, saveTeq, workingOn } from "./lib/files";
  import Icon, { type IconName } from "./lib/Icon.svelte";
  import InsertPanel from "./lib/InsertPanel.svelte";
  import Layers from "./lib/Layers.svelte";
  import BlobIcon from "./lib/BlobIcon.svelte";
  import { look, type Look, wear } from "./lib/look";
  import Mascot from "./lib/Mascot.svelte";
  import { aBlank } from "./lib/starters";
  import { isLottie, readLottie } from "./lib/lottie-in";
  import MergeDialog from "./lib/MergeDialog.svelte";
  import PluginBox from "./lib/PluginBox.svelte";
  import CutDialog from "./lib/CutDialog.svelte";
  import ManyDialog from "./lib/ManyDialog.svelte";
  import PluginsDialog from "./lib/PluginsDialog.svelte";
  import type { Plugin } from "./lib/plugins";
  import { unpack } from "./lib/share";
  import ShareDialog from "./lib/ShareDialog.svelte";
  import PrintDialog from "./lib/PrintDialog.svelte";
  import Play from "./lib/Play.svelte";
  import { commands } from "./lib/commands";
  import type { Entry } from "./lib/menus";
  import ContextMenu from "./lib/ContextMenu.svelte";
  import Finder from "./lib/Finder.svelte";
  import Tips from "./lib/Tips.svelte";
  import { keyText } from "./lib/tools";
  import ToolDock from "./lib/ToolDock.svelte";
  import Stage from "./lib/Stage.svelte";
  import TimelineDock from "./lib/TimelineDock.svelte";

  let stage = $state<Stage>();
  /** On a phone, all of a page's screens are up. */
  const over = $derived(panels.phone && editor.many && editor.overview && !editor.playing && !history.shown && !history.pair);
  let menu = $state<HTMLDetailsElement>();
  let dialog = $state<"" | "export" | "video" | "print" | "merge" | "code" | "share" | "plugins" | "account" | "words" | "names">("");
  // ---- accounts, links and other people ----------------------------------------------
  /** A link is being opened: nothing of ours is shown first. */
  let opening = $state(!!linkHere()), signing = $state(false), copying = $state(false);
  const gate = $derived(!opening && signing);
  const covered = $derived(gate || opening || !!online.shut);
  const beside = $derived(history.shown || online.notesShown);
  let toured = $state(!!linkHere()); // somebody who came for a design sees the design
  try { toured ||= !!localStorage.getItem("teqli.toured"); } catch { /* shown again */ }
  const touring = $derived(online.able && !toured && !gate && !opening && !online.shut && !online.older && recent.list().length < 2 && !editor.choosing && !editor.guest && !editor.playing && !editor.styling && !editor.library && !dialog);
  const kept = $derived(claude ? chat.state : !online.project ? (online.signedIn && !online.paused && !online.older && !recent.get(editor.id)?.here && editor.doc.nodes?.length ? "Saving…" : "Saved on this device") : online.stuck ? online.stuck : online.paused ? "Reconnect Drive" : !online.live ? "Offline" : online.waiting || online.sending ? "Saving…" : "Saved");
  $effect(() => { if (online.wantShare) { online.wantShare = false; dialog = "share"; } });
  $effect(() => { if (history.shown) untrack(() => { online.notesShown = false; }); });
  function notes() { if (!online.notesShown) { history.close(); editor.bare = editor.sheet = false; if (panels.phone) editor.drawer = ""; online.refreshNotes(); } online.notesShown = !online.notesShown; }
  const mayNote = $derived(online.talks && (online.project?.role ?? 0) >= 2 && !!online.me);
  async function takeCopy() { if (copying) return; copying = true; try { await online.copy(); stage?.fit(); editor.say("This copy is yours to change."); } catch (e) { editor.say(why(e)); } finally { copying = false; } }
  const faces = $derived([...new Map(online.people.filter((p) => p.user !== online.me?.id).map((p) => [p.user ?? p.id, p])).values()]);
  const leader = $derived(online.people.find((p) => p.id === online.following));
  let plugin = $state.raw<Plugin | null>(null);
  let exportMenu = $state<HTMLDetailsElement>();
  const keys: Record<string, Tool> = { v: "select", h: "hand", r: "rect", o: "ellipse", t: "text", f: "frame", p: "pen", l: "line", y: "polygon", s: "star" };

  const DRAWERS = [["templates", "Templates"], ["layers", "Layers"], ["insert", "Insert"]] as const;
  const NAMES: Record<PanelId, () => string> = { drawer: () => DRAWERS.find(([id]) => id === editor.drawer)?.[1] ?? "Layers", look: () => "Look and Life", past: () => "History", notes: () => "Comments", time: () => "Timeline" };
  const LOOK_ICONS = { device: "device", dark: "moon", light: "sun" } as const;
  const turnLook = () => { worn = LOOKS[worn][0]; wear(worn); };
  /** Four sizes for the editor itself. */
  function pickSize(e: MouseEvent & { currentTarget: HTMLElement }) {
    const b = e.currentTarget.getBoundingClientRect();
    editor.menuAt = { x: b.right + 8, y: b.top, under: [], items: [SIZES.map(([id, name]) => ({ name, icon: size.now === id ? ("check" as const) : undefined, run: () => size.set(id) }))] };
  }
  const nextSize = () => size.set(SIZES[(SIZES.findIndex(([id]) => id === size.now) + 1) % SIZES.length][0]);
  const LOOKS: Record<Look, [Look, string]> = { device: ["dark", "Auto"], dark: ["light", "Dark"], light: ["device", "Light"] };
  let worn = $state(look());
  const narrow = matchMedia("(max-width: 860px)");
  panels.phone = narrow.matches;
  narrow.addEventListener("change", () => { panels.phone = narrow.matches; editor.sheet = false; if (narrow.matches) editor.drawer = ""; });
  editor.drawer = innerWidth < 1100 || editor.simple ? "" : "layers";
  // On a phone one sheet is open at a time, and picking something closes what was being chosen from.
  $effect(() => { if (editor.selection.length) untrack(() => { if (panels.phone) editor.drawer = ""; }); });

  // ---- what floats, and how much of the canvas it leaves free -----------------------
  let canvas = $state<HTMLElement>();
  const shown = $derived<PanelId[]>(editor.playing || editor.bare ? [] : editor.guest ? (online.notesShown ? ["notes"] : editor.selection.length && !panels.phone ? ["look"] : []) : [...(editor.drawer && !history.past ? ["drawer" as const] : []), ...(history.shown ? ["past" as const] : online.notesShown ? ["notes" as const] : !panels.phone || editor.sheet ? ["look" as const] : []), ...(editor.animating && !editor.simple && !panels.phone && !history.past ? ["time" as const] : [])]);
  const on = (at: Spot) => shown.filter((id) => panels.places[id].at === at).sort((a, b) => panels.places[a].order - panels.places[b].order);
  // Panel sizes and the room around them are kept for the largest interface, and drawn smaller for the others.
  const EDGE = $derived(EDGE1 * size.scale), GAP = $derived(GAP1 * size.scale), FOOT = $derived(FOOT1 * size.scale), u = (v: number) => v * size.scale;
  const wide = (at: Spot) => Math.max(0, ...on(at).filter((id) => !panels.places[id].folded).map((id) => panels.places[id].w * size.scale));
  const line = $derived(on("bottom").some((id) => !panels.places[id].folded) ? Math.min(u(panels.places.time.h), Math.max(u(160), panels.area.height - u(260))) : 0);
  const lineRight = $derived(wide("right") ? wide("right") + EDGE * 2 : EDGE);
  const room = $derived.by(() => {
    if (panels.phone) return { l: 0, r: 0, t: 0, b: Math.round(panels.area.height * (editor.drawer || editor.sheet || beside ? 0.64 : editor.picking ? 0.58 : 0)) || 74, side: 10 };
    if (editor.bare) return { l: 0, r: 0, t: 0, b: 0, side: 40 };
    let l = wide("left") ? wide("left") + EDGE : 0, r = wide("right") ? wide("right") + EDGE : 0;
    if (panels.area.width - l - r < 300) l = 0;
    if (panels.area.width - l - r < 300) r = 0;
    const pills = (at: Spot) => on(at).length > 0 && on(at).every((id) => panels.places[id].folded);
    return { l, r, t: u(pills("right") || pills("left") ? 122 : 66), b: line ? line + u(76) : u(60), side: u(30) };
  });
  $effect(() => { editor.room = room; });
  $effect(() => {
    if (!canvas) return;
    const seen = new ResizeObserver(() => (panels.area = { width: canvas!.clientWidth, height: canvas!.clientHeight }));
    seen.observe(canvas);
    return () => seen.disconnect();
  });
  function turnTo(id: (typeof DRAWERS)[number][0]) {
    const open = editor.drawer === id && !editor.styling && !editor.library && !panels.places.drawer.folded && !editor.bare && !editor.choosing;
    editor.bare = editor.sheet = editor.choosing = editor.styling = false; editor.library = null;
    if (panels.phone || history.past) history.close();
    if (panels.phone) online.notesShown = false;
    editor.drawer = open ? "" : id;
    if (!open && panels.places.drawer.folded) panels.fold("drawer", false);
  }
  function style() { if (editor.styling) return void (editor.styling = false); editor.bare = editor.sheet = editor.choosing = editor.playing = false; editor.library = null; history.close(); if (panels.phone) editor.drawer = ""; styler.open(); }
  function life() { editor.openLife(); }

  onMount(async () => {
    const example = new URLSearchParams(location.search).get("example");
    styler.ready();
    if (claude) return void stage?.fit(); // the chat opened it already
    const kept = await editor.restore();
    if (kept) stage?.fit();
    if (example && /^[\w-]+$/.test(example)) {
      window.history.replaceState(null, "", location.pathname); // so a reload keeps what was changed
      const file = await fetch(`../examples/${example}.teq.json`).then((r) => (r.ok ? r.text() : ""), () => "");
      if (file) { await load(file); if (kept) editor.say("Undo brings back the design you were working on."); }
      else editor.say("That example couldn't be loaded.");
    }
    const given = location.hash.slice(1);
    if (given.length > 40 && !given.startsWith("p=")) {
      window.history.replaceState(null, "", location.pathname);
      const file = await unpack(given).catch(() => "");
      if (file) { await load(file); if (kept) editor.say("Opened your copy. Undo brings back the design you were working on."); }
      else editor.say("That link is damaged. It may have been cut short.");
    }
    if (!editor.doc.nodes?.length && !kept) { await load(blob); editor.begin(); if (!example) editor.choosing = "projects"; }
    await online.start();
    const link = linkHere();
    if (!link) opening = false;
    if (link && online.able) { editor.choosing = false; if (await online.visit(link)) stage?.fit(); }
    else if (link) online.shut = { link, kind: "off" };
    else await online.opened(editor.id);
    opening = false;
    online.sendAll();
    addEventListener("pagehide", editor.flush);
  });

  $effect(() => { if (editor.refitted) untrack(() => stage?.fit()); });

  $effect(() => { if (editor.closer) untrack(() => stage?.zoomTo()); });

  async function load(json: string | null | undefined, path = "", id = "") {
    closeMenus();
    if (!json) return;
    try {
      const raw = JSON.parse(json);
      if (isLottie(raw)) return await openLottie(new TextEncoder().encode(json));
      if (claude) return await instead(raw);
      await editor.open(json, id);
      workingOn(path);
      stage?.fit();
    } catch (e) {
      editor.say(`That file couldn't be opened: ${e instanceof Error ? e.message : e}`);
    }
  }
  async function openLottie(bytes: Uint8Array) {
    const { doc, skipped } = await readLottie(bytes);
    if (claude) await instead(doc); else await editor.open(JSON.stringify(doc));
    workingOn("");
    stage?.fit();
    editor.say(skipped.length ? `Opened. Left out: ${skipped.join(", ")}.` : "Opened. Press Play to see it move.");
  }
  /** Beside a chat there is one file, so another design takes the place of what is in it. */
  async function instead(doc: Parameters<typeof editor.become>[0]) { await editor.become(doc); stage?.fit(); editor.say("This took the place of your design. Undo brings it back."); }
  $effect(() => { if (claude && (editor.choosing === "projects" || editor.choosing === "bin")) { editor.choosing = false; editor.say("Ask Claude to open another design."); } });
  function closeMenus() {
    if (menu) menu.open = false;
    if (exportMenu) exportMenu.open = false;
  }
  const open = async () => { const f = await openFile(); await load(f?.text, f?.path); };
  const save = () => run(async () => { if (claude) { await chat.now(); if (chat.state === "Saved") editor.say(`Saved in ${chat.place}`); } else if ((await saveTeq(editor.file())) && desktop) editor.say("Saved."); });
  async function run(job: () => unknown, done = "") {
    closeMenus();
    try {
      await job();
      if (done) editor.say(done);
    } catch (e) {
      editor.say(e instanceof Error ? e.message : String(e));
    }
  }

  /** What is picked, or the whole screen, ready to be a picture. */
  const cut = () => { const doc = editor.alone(); return editor.selection.length ? only(doc, editor.selection) : doc.board.clear ? clear(doc) : doc; };
  const copyAs = (kind: "png" | "svg") => run(async () => { const doc = cut(); if (kind === "svg") await copyWords(documentSvg(doc)); else await copyPicture(() => picture(doc, { kind: "png", size: 2 })); }, kind === "svg" ? "Copied as SVG." : "Copied as a picture. Paste it in a chat or a document.");
  const saveOut = () => run(async () => {
    const doc = editor.alone(), tops = editor.selected.filter((n) => !n.part);
    await savePieces(tops.flatMap((n) => { const d = only(doc, [n.id]); return (n.exports ?? [{ kind: "png" as const, size: 2, end: "@2x" }]).map((out) => ({ name: n.name ?? "layer", doc: d, out })); }), doc.name ?? "design");
  });

  const all = commands({
    fit: () => stage?.fit(), zoomTo: () => stage?.zoomTo(), zoomBy: (k) => stage?.zoomBy(k), zoomFull: () => stage?.zoomBy(1 / editor.zoom),
    copy: () => { editor.copy(); navigator.clipboard?.writeText(MARK).catch(() => {}); },
    addPicture: () => run(async () => editor.addFiles(await pickFiles("image/png,image/jpeg,image/webp,image/gif,image/svg+xml,.svg", true))),
    copyAs, inspect: () => { online.notesShown = false; if (history.shown) history.close(); if (editor.simple) editor.setSimple(false); editor.panel = "inspect"; if (panels.phone) editor.sheet = true; panels.fold("look", false); }, saveOut, save, open: () => run(open), blank: () => load(JSON.stringify(aBlank("Untitled", 800, 560, "animated"))), dialog: (d) => (dialog = d),
    picture: (type) => run(() => savePicture(editor.alone(), type)), svg: () => run(() => saveSvg(editor.alone())), pdf: () => run(() => savePdf(editor.alone())), style, teq: () => run(() => exportTeq(editor.file())),
  });

  function onkeydown(e: KeyboardEvent) {
    const el = e.target as HTMLElement;
    const inField = !!el.closest?.("input:not([type=checkbox]):not([type=range]), textarea, select");
    const cmd = e.metaKey || e.ctrlKey;
    const k = e.key.toLowerCase();
    const act = (f: () => unknown) => { e.preventDefault(); f(); };
    if (gate || opening || online.shut || online.asking) return;
    if (editor.guest) {
      if (dialog || inField) return;
      if (k === "escape") return void (editor.playing = false);
      if (cmd && k === "enter") return act(() => (editor.playing = !editor.playing));
      if (editor.playing) return;
      if ((e.shiftKey && e.code === "Digit1") || (cmd && k === "0")) return act(() => stage?.fit());
      if (cmd && (k === "=" || k === "+")) return act(() => stage?.zoomBy(1.25));
      if (cmd && k === "-") return act(() => stage?.zoomBy(0.8));
      if (cmd && k === "s") return act(() => editor.say("Make a copy to save it."));
      if (k === "c" && !cmd && mayNote) return act(() => { online.note = null; online.noting = !online.noting; });
      return;
    }
    if (cmd && k === "s") return act(save);
    if (cmd && k === "o") return act(() => run(open));
    if (dialog || history.bringing) return;
    if (cmd && k === "h" && e.altKey) return act(() => history.toggle());
    if (history.past || history.pair) return;
    if (editor.styling) {
      if (cmd && k === "z" && !inField) return act(e.shiftKey ? styler.redo : styler.undo);
      if (k === "escape") { if (editor.picking) return void (editor.picking = null); if (inField) return el.blur(); if (styler.starting) return void (styler.starting = false); return void (editor.styling = false); }
      if (e.altKey && !cmd && /^Digit[1234]$/.test(e.code)) return act(() => (e.code === "Digit4" ? style() : turnTo((["templates", "layers", "insert"] as const)[+e.code[5] - 1])));
      if (!(cmd && k === "k")) return;
    }
    if (cmd && k === "k") return act(() => { if (!editor.playing && !editor.choosing) editor.finding = true; });
    if (cmd && k === "\\") return act(() => (editor.bare = !editor.bare));
    if (cmd && k === "enter") return act(() => (editor.playing = !editor.playing));
    if (k === "escape") {
      if (editor.picking) return void (editor.picking = null);
      if (editor.choosing) return void (editor.choosing = false);
      if (menu?.open || exportMenu?.open) return closeMenus();
      if (editor.playing) return void (editor.playing = false);
      if (inField) return el.blur();
      if (asks.on || asks.open) return asks.stop();
      if (stage?.drawing()) return stage.endPen();
      if (editor.tool !== "select") return void (editor.tool = "select");
      if (editor.points) return void (editor.points = "");
      if (editor.inside && editor.leave()) return;
      return editor.select([]);
    }
    if (inField || editor.playing || editor.choosing || (editor.library && k !== "escape")) return;
    if (cmd && e.shiftKey && !e.altKey && k === "c") return act(() => copyAs("png"));
    if (cmd && e.altKey && e.code === "KeyC") return act(() => editor.copyStyle());
    if (cmd && e.altKey && e.code === "KeyV") return act(() => editor.pasteStyle());
    if (cmd && k === "f" && !e.altKey && !e.shiftKey) return act(() => (dialog = "words"));
    if (e.shiftKey && !cmd && !e.altKey && k === "r" && !editor.simple) return act(() => editor.showRulers());
    if (e.shiftKey && !cmd && !e.altKey && k === "g" && !editor.simple) return act(() => all.find((c) => c.id === "lines")!.run());
    if (cmd && e.shiftKey && k === "h") return act(() => editor.toggleHidden());
    if (cmd && e.shiftKey && k === "l") return act(() => editor.toggleLock());
    if (e.altKey && !cmd && /^Digit[1234]$/.test(e.code)) {
      if (e.code === "Digit4") return act(style);
      const to = (["templates", "layers", "insert"] as const)[+e.code[5] - 1];
      return act(() => { if (to !== "layers" || !editor.simple || editor.many) turnTo(to); });
    }
    if (e.shiftKey && !cmd && e.code === "Digit1") return act(() => stage?.fit());
    if (e.shiftKey && !cmd && e.code === "Digit2") return act(() => stage?.zoomTo());
    if (e.shiftKey && !cmd && e.code === "Digit0") return act(() => stage?.zoomBy(1 / editor.zoom));
    if (cmd) {
      if (k === "z") return act(e.shiftKey ? editor.redo : editor.undo);
      if (k === "y") return act(editor.redo);
      if (k === "d") return act(editor.duplicate);
      if (k === "g") return act(() => (e.shiftKey ? editor.ungroup() : editor.group("group")));
      if (k === "a") return act(() => editor.selectAll());
      if (k === "=" || k === "+") return act(() => stage?.zoomBy(1.25));
      if (k === "-") return act(() => stage?.zoomBy(0.8));
      if (k === "0") return act(() => stage?.fit());
      return;
    }
    if (k === "enter" && stage?.drawing()) return act(() => stage?.endPen());
    if (k === "enter" && !el.closest("button, a, summary, [role=tab]") && editor.one && ["rect", "ellipse", "text"].includes(editor.one.type)) return act(() => editor.write(true));
    if (k === "delete" || k === "backspace") return act(() => stage?.deletePoint() || editor.remove());
    if (k === "a" && e.shiftKey && !editor.simple) return act(() => editor.addLayout());
    if (k === "l" && e.shiftKey && !editor.simple) return void (editor.tool = "arrow");
    const far = e.shiftKey ? 10 : 1;
    if (k === "c" && !e.shiftKey && !e.altKey && mayNote) return act(() => { online.note = null; online.noting = !online.noting; });
    if (claude && k === "c" && !e.shiftKey && !e.altKey) return act(() => (asks.on || !editor.selection.length ? asks.turn() : asks.picked()));
    const arrows: Record<string, [number, number]> = { arrowleft: [-far, 0], arrowright: [far, 0], arrowup: [0, -far], arrowdown: [0, far] };
    if (arrows[k] && !el.closest("input")) return act(() => editor.nudge(...arrows[k]));
    if (e.code === "BracketRight") return editor.order(e.shiftKey ? "top" : "up");
    if (e.code === "BracketLeft") return editor.order(e.shiftKey ? "bottom" : "down");
    if (keys[k] && !e.altKey && (!editor.simple || SIMPLE_TOOLS.includes(keys[k]))) { editor.tool = keys[k]; editor.points = ""; }
  }

  /** Our own menu everywhere. What has one of its own has answered already; here are words, and the rest of the app. */
  function oncontextmenu(e: MouseEvent) {
    if (e.defaultPrevented) return;
    e.preventDefault();
    const usual = (e.target as Element).closest?.<HTMLInputElement | HTMLTextAreaElement>('textarea, input:not([type="checkbox"], [type="range"], [type="radio"])');
    const at = { x: e.clientX, y: e.clientY, under: [] };
    if (usual) {
      const el = usual;
      el.focus();
      const from = el.selectionStart, to = el.selectionEnd, some = from === null || from !== to;
      const back = (job: () => unknown) => () => { el.focus(); try { el.setSelectionRange(from, to); } catch { /* number fields can't */ } return job(); };
      const own = el.id === "node-text" ? editor.one : null;
      const groups: Entry[][] = [
        [...(some ? [{ name: "Cut", icon: "cut" as const, keys: "mod X", run: back(() => document.execCommand("cut")) }, { name: "Copy", icon: "copy" as const, keys: "mod C", run: back(() => document.execCommand("copy")) }] : []),
          { name: "Paste", icon: "paste", keys: "mod V", run: back(async () => { const text = await navigator.clipboard?.readText().catch(() => ""); if (text) document.execCommand("insertText", false, text); else editor.say("There are no words to paste."); }) },
          { name: "Select all", icon: "all", keys: "mod A", run: () => { el.focus(); el.select(); } }],
        own ? [{ name: (own.look.fontWeight ?? 400) >= 600 ? "Not bold" : "Bold", icon: "bold", run: () => editor.set({ fontWeight: (own.look.fontWeight ?? 400) >= 600 ? 400 : 700 }) }] : [],
      ];
      editor.menuAt = { ...at, field: true, items: groups };
    } else if (!editor.guest && !gate && !editor.playing && !editor.choosing && !dialog && !history.past && !history.pair && !editor.styling && !editor.library) editor.menuAt = { ...at, items: [
      [{ name: editor.bare ? "Show the panels" : "Hide the panels", icon: "focus", keys: "mod \\", run: () => (editor.bare = !editor.bare) }, ...(panels.changed ? [{ name: "Put panels back", icon: "undo" as const, run: () => panels.reset() }] : [])],
      [{ name: "Find anything", icon: "search", keys: "mod K", run: () => (editor.finding = true) }, { name: "Your projects", icon: "home", run: () => (editor.choosing = "projects") }],
    ] };
  }

  // Copying layers also marks the system clipboard, so pasting knows which was copied last.
  const MARK = "Teqli layers";
  const busy = (e: ClipboardEvent) => editor.playing || editor.guest || !!(e.target as Element).closest?.("input, textarea, select") || !!getSelection()?.toString();
  function oncopy(e: ClipboardEvent) {
    if (busy(e) || !editor.selection.length) return;
    e.preventDefault();
    e.clipboardData?.setData("text/plain", MARK);
    editor.copy();
  }
  function oncut(e: ClipboardEvent) {
    oncopy(e);
    if (e.defaultPrevented) editor.remove();
  }
  function onpaste(e: ClipboardEvent) {
    if (editor.playing || editor.guest || gate || (e.target as Element).closest?.("input, textarea, select")) return;
    const files = [...(e.clipboardData?.files ?? [])], text = e.clipboardData?.getData("text/plain").trim() ?? "";
    e.preventDefault();
    if (text === MARK) return void editor.paste();
    if (files.length) return void run(() => editor.addFiles(files));
    if (/^(<\?xml[^>]*>\s*)?(<!--[\s\S]*?-->\s*)?<svg[\s>]/i.test(text)) return void run(() => editor.addSvg(text, "SVG"));
  }
</script>

<svelte:window {onkeydown} {oncontextmenu} {oncopy} {oncut} {onpaste} onpointerdown={(e) => { if (!(e.target as Element).closest("details")) closeMenus(); }} />

<div class="app" class:playing={editor.playing}>
  {#if !panels.phone && !editor.guest}
    <nav class="rail" aria-label="Menu" inert={!!editor.choosing || covered}>
      {@render files()}
      {#if !editor.playing}{@render drawers()}{/if}
      <button class="item look" aria-label="Look: {LOOKS[worn][1]}" title="Dark, light, or the same as this device" onclick={turnLook}><BlobIcon name={worn} />{LOOKS[worn][1]}</button>
      <button class="item" aria-label="Size of the editor: {size.name}" aria-haspopup="menu" title="How big the bars, panels, words and buttons are" onclick={pickSize}><BlobIcon name="size" />Size</button>
    </nav>
  {:else if panels.phone && !history.past && !history.pair}
    <header class="phone" inert={!!editor.choosing || covered}>
      {#if editor.playing}<span class="playing-note">Playing live. Touch it.</span>{:else if editor.guest}{@render whose()}{#if online.project?.copies}<button class="btn icon" aria-label="Make a copy" onclick={takeCopy}><Icon name="copy" /></button>{/if}{:else}
        {#if editor.many && !editor.overview}<button class="tiny" aria-label="All screens" onclick={() => { editor.select([]); editor.drawer = ""; editor.sheet = false; editor.overview = true; }}><Icon name="layout" /></button>{:else}{@render files()}{/if}
        {@render steps()}
        {#if editor.many}<b class="where">{editor.overview ? editor.doc.name || "Untitled" : editor.nameOf(editor.at)}</b>{:else}<span class="gap">{#if claude}<small class="saved" role="status">{kept}</small>{/if}</span>{/if}
        {@render share()}
      {/if}
      {@render play()}
    </header>
  {/if}

  <main bind:this={canvas} inert={!!editor.choosing || covered} style:--left-foot="{line ? line + u(28) : FOOT}px" style:--line="{line}px" style:--line-right="{lineRight}px" style:--dock-foot="{line ? line + u(26) : u(16)}px" style:--dock-at={line ? `calc((100% - ${lineRight - EDGE}px) / 2)` : "50%"}
    style:--zoom-foot="{line && lineRight === EDGE ? line + u(26) : u(16)}px" style:--edge="{EDGE}px" style:--gap="{GAP}px" class:looking={!!history.past} class:full={panels.phone && (editor.drawer || editor.sheet || beside)}>
    {#if editor.playing}
      <Play />
      {#if !panels.phone}<div class="isle right">{@render play()}</div>{/if}
    {:else}
      <Stage bind:this={stage} />
      {#if online.talks && online.project && !history.past && !history.pair && !editor.styling && !editor.library && !over}<Together />{/if}
      {#if claude && !history.past && !history.pair && !editor.styling && !editor.library && !over}<AskClaude />{/if}
      {#if leader}<div class="with" role="status"><Face name={leader.name} who={leader.user ?? leader.id} size={28} /><span>Following {leader.name.split(" ")[0]}</span><button onclick={() => online.follow("")}>Stop</button></div>{/if}
      {#if over}<Overview />{/if}
      {#if history.past}{#key history.past}<Past past={history.past} left={wide("left") ? wide("left") + EDGE : 0} right={panels.phone ? 0 : wide("right") ? wide("right") + EDGE : 0} foot={panels.phone ? Math.round(panels.area.height * 0.46) : 0} />{/key}{/if}
      {#if history.pair}<Compare />{/if}
      {#if editor.styling}<StylePage />{/if}
      {#if editor.library}<LibraryPage />{/if}
      {#if editor.guest}
        {#if !panels.phone}
          <div class="isle left visiting"><button class="mark" aria-label="Teqli: your projects" onclick={() => { editor.choosing = "projects"; }}><Mascot /></button>{@render whose()}<span class="role"><Icon name="eye" two />{online.project?.role === 2 ? "You can comment" : "You can look"}</span></div>
          <div class="isle right">
            {#if faces.length}{@render who()}{/if}
            {#if online.project?.copies}<button class="btn" disabled={copying} onclick={takeCopy}><Icon name="copy" two />Make a copy</button>{/if}{@render play()}</div>
        {/if}
        <div class="pill"><span>Made with Teqli</span><button class="btn" onclick={() => (editor.choosing = "projects")}>Make your own</button></div>
        {#each ["left", "right", "free"] as const as at (at)}<div class="side {at}">{#each on(at) as id (id)}{@render panel(id)}{/each}</div>{/each}
      {:else if editor.bare && !panels.phone}
        <div class="isle right"><button class="btn" title="Show the panels ({keyText('mod \\')})" onclick={() => (editor.bare = false)}><Icon name="focus" />Show panels</button>{@render play()}</div>
      {:else}
        {#if !panels.phone && !history.past && !history.pair}
          <div class="isle left">
            <div class="name">
              <input class="title" aria-label="Design name" value={editor.doc.name ?? ""} onchange={(e) => { const name = e.currentTarget.value.trim() || "Untitled"; editor.change((d) => { d.name = name; }); }} />
              {#if kept === "Reconnect Drive"}<button class="again" data-google title="Your work is safe on this device. Google asks again after an hour or so" onclick={() => online.connect().catch(online.tell)}>{kept}</button>
              {:else}<span title={kept === "Offline" ? "Your work is saved on this device, and goes to Google Drive when you are back online" : undefined}>{history.from ? `A copy of ${history.from.name}` : editor.pages.length > 1 && ["Saved", "Saved on this device"].includes(kept) ? `Page: ${editor.page?.name}` : kept}</span>{/if}
            </div>
            {@render steps()}
          </div>
          {#if faces.length}<div class="faces">{@render who()}</div>{/if}
          <div class="isle right">
            <div class="switch" role="radiogroup" aria-label="How much to show">
              {#each [["Simple", true], ["Pro", false]] as const as [name, on]}<button role="radio" aria-checked={editor.simple === on} onclick={() => editor.setSimple(on)}>{name}</button>{/each}
            </div>
            {@render share()}{@render play()}
          </div>
        {/if}
        {#if !panels.moving && !editor.animating && !panels.phone && !history.past && !history.pair}<QuickBar {life} />{/if}
        {#if !over && !history.past && !history.pair && (!panels.phone || (!editor.selection.length && !editor.drawer && !editor.sheet && !beside))}<ToolDock />{/if}
        {#if !panels.phone && !history.past && !history.pair}
          <div class="zoom">
            {#if !editor.simple}<button class="only" class:on={editor.animating} aria-pressed={editor.animating} aria-label="Timeline" title="Timeline: move things over time" onclick={() => { editor.animate(!editor.animating); if (editor.animating) panels.fold("time", false); }}><Icon name="timeline" /></button><hr />{/if}
            <button class="only" aria-label="Zoom out" onclick={() => stage?.zoomBy(0.8)}><Icon name="minus" /></button>
            <button class="much" title="See the whole design (⇧1)" onclick={() => stage?.fit()}>{Math.round(editor.zoom * 100)}%</button>
            <button class="only" aria-label="Zoom in" onclick={() => stage?.zoomBy(1.25)}><Icon name="plus" /></button>
            <button class="only" aria-label="Hide the panels" title="Hide everything but the design ({keyText('mod \\')})" onclick={() => (editor.bare = true)}><Icon name="focus" /></button>
          </div>
        {/if}
        {#each ["left", "right", "bottom", "free"] as const as at (at)}
          <div class="side {at}" class:over={panels.moving && panels.places[panels.moving.id].at === at}>
            {#each on(at) as id (id)}{@render panel(id)}{/each}
            {#if panels.moving?.to === at && at !== "free"}<div class="slot">Let go to put {NAMES[panels.moving.id]()} here</div>{/if}
          </div>
        {/each}
      {/if}
    {/if}
    {#if !editor.choosing}{@render message()}{/if}
  </main>

  {#if panels.phone && !editor.playing}
    {#if !editor.guest && !editor.drawer && !editor.sheet && !over && !beside && !history.pair && !editor.styling && !editor.library}<PhoneBar {life} />{/if}
    {#if !history.past && !history.pair && !editor.guest}<nav class="rail" aria-label="Menu" inert={!!editor.choosing || covered}>{@render drawers()}</nav>{/if}
  {/if}

  {#if editor.cutting}<CutDialog id={editor.cutting} close={() => (editor.cutting = "")} />{/if}
  {#if dialog === "words" || dialog === "names"}<ManyDialog what={dialog} close={() => (dialog = "")} />{/if}
  {#if dialog === "export"}<ExportDialog close={() => (dialog = "")} />{:else if dialog === "video"}<VideoDialog close={() => (dialog = "")} />{:else if dialog === "print"}<PrintDialog close={() => (dialog = "")} />{:else if dialog === "merge"}<MergeDialog close={() => (dialog = "")} />{:else if dialog === "share"}<ShareDialog close={() => (dialog = "")} signIn={() => { dialog = ""; signing = true; }} />{:else if dialog === "plugins"}<PluginsDialog close={() => (dialog = "")} run={(p) => { dialog = ""; plugin = p; }} />{:else if dialog === "account" && online.me}<AccountDialog close={() => (dialog = "")} />{:else if dialog === "code"}<CodeDialog close={() => (dialog = "")} />{/if}
  {#if plugin && !editor.playing}{#key plugin}<PluginBox {plugin} close={() => (plugin = null)} />{/key}{/if}
  {#if editor.picking && !editor.playing}{#key editor.picking}<ColourPicker />{/key}{/if}
  {#if editor.follower && !editor.playing}{#key editor.follower}<NamePicker />{/key}{/if}
  {#if editor.menuAt && !editor.playing}{#key editor.menuAt}<ContextMenu {all} {life} />{/key}{/if}
  {#if editor.finding}<Finder {all} load={(doc) => load(JSON.stringify(doc))} />{/if}
  {#snippet message()}
    {#if editor.message}<div class="message" class:above={!!editor.choosing} role="status"><span>{editor.message}</span>{#if editor.offer}<button onclick={() => { const run = editor.offer?.run; editor.message = ""; editor.offer = null; run?.(); }}>{editor.offer.name}</button>{/if}</div>{/if}
  {/snippet}
  {#if editor.choosing}{@render message()}{/if}
  {#if editor.choosing && !gate}<Start account={() => (dialog = "account")} signIn={() => (signing = true)} open={() => run(async () => { const f = await openFile(); if (f) { editor.choosing = false; await load(f.text, f.path); } })} use={async (doc, id) => { editor.choosing = false; await load(JSON.stringify(doc), "", id); }} />{/if}
  {#if history.bringing}{#key history.bringing}<BringIn copy={history.bringing.copy} close={() => (history.bringing = null)} />{/key}{/if}
  {#if online.asking && !editor.choosing}<ClashDialog mine={online.asking.mine} theirs={online.asking.theirs} clashes={online.asking.clashes} />{/if}
  {#if opening}<div class="opening" role="status">Opening…</div>{/if}
  {#if online.shut && !signing}<Shut home={() => { online.shut = null; online.address(); editor.choosing = "projects"; }} />{/if}
  {#if gate}<Account close={() => (signing = false)} />{:else if online.signedIn && online.older}<OlderDialog />{/if}
  {#if touring}<Tour close={() => (toured = true)} />{/if}
  <Tips />
</div>

{#snippet panel(id: PanelId)}
  {#if id === "drawer"}
    <Panel id="drawer" name={NAMES.drawer()} close={() => (editor.drawer = "")}>
      {#snippet art()}<BlobIcon name={editor.drawer || "layers"} size={26} />{/snippet}
      {#if editor.drawer === "layers"}<Layers />{:else if editor.drawer === "insert"}<InsertPanel />{:else}<TemplatesPanel use={(doc) => load(JSON.stringify(doc))} />{/if}
    </Panel>
  {:else if id === "look"}
    <Panel id="look" name="Settings" folded="Look and Life" close={() => (editor.sheet = false)}>
      {#snippet art()}{#if editor.one}<Thumb doc={editor.doc} node={editor.one} size={26} />{:else}<Icon name="sliders" />{/if}{/snippet}
      <div class="tabs" data-grab>
        <div class="switch" role="tablist" aria-label="Settings">
          {#each (editor.guest ? [["inspect", "Values and code"]] : [["design", "Look"], ["behave", "Life"], ...(editor.simple ? [] : [["inspect", "Code"]])]) as ["design" | "behave" | "inspect", string][] as [id, name]}<button role="tab" aria-selected={editor.guest || editor.panel === id} onclick={() => (editor.panel = id)}>{#if id === "behave"}<i></i>{/if}{name}</button>{/each}
        </div>
        {#if !panels.phone}<button class="tiny" aria-label="Fold this panel away" title="Fold this panel away" onclick={() => panels.fold("look")}><Icon name="minus" /></button>{/if}
      </div>
      {#if editor.guest || (editor.panel === "inspect" && !editor.simple)}<InspectPanel />{:else if editor.panel === "behave"}<LifePanel />{:else}<DesignPanel />{/if}
    </Panel>
  {:else if id === "notes"}
    <Panel id="notes" name="Comments" close={() => (online.notesShown = false)}>
      {#snippet art()}<Icon name="comment" />{/snippet}
      <NotesPanel />
    </Panel>
  {:else if id === "past"}
    <Panel id="past" name="History" close={() => history.close()}>
      {#snippet art()}<Icon name="history" />{/snippet}
      <HistoryPanel />
    </Panel>
  {:else}
    <Panel id="time" name="Timeline">
      {#snippet art()}<Icon name="timeline" />{/snippet}
      <TimelineDock />
    </Panel>
  {/if}
{/snippet}

{#snippet drawers()}
  <div class="drawers" role="tablist" aria-label="Add and arrange">
    {#each DRAWERS as [id, name]}{#if id !== "layers" || !editor.simple || editor.many || panels.phone}
      <button class="item" role="tab" aria-selected={editor.drawer === id && !editor.bare && !editor.choosing && !editor.styling} title={editor.drawer === id ? `Close ${name}` : name} onclick={() => turnTo(id)}><BlobIcon name={id} />{name}</button>
    {/if}{/each}
    <button class="item" role="tab" aria-selected={editor.styling} title={editor.styling ? "Close Style" : "Style: colours, letters and everything they make"} onclick={style}><BlobIcon name="style" />Style</button>
  </div>
{/snippet}
{#snippet steps()}
  <div class="steps">
    <button class="tiny" aria-label="Undo" title="Undo ({keyText('mod Z')})" disabled={!editor.canUndo} onclick={editor.undo}><Icon name="undo" /></button>
    <button class="tiny" aria-label="Redo" title="Redo ({keyText('mod shift Z')})" disabled={!editor.canRedo} onclick={editor.redo}><Icon name="redo" /></button>
    {#if !panels.phone}<button class="tiny" class:on={history.shown} aria-label="History" aria-pressed={history.shown} title="History ({keyText('mod alt H')})" onclick={() => history.toggle()}><Icon name="history" /></button>{#if online.talks && online.project}<button class="tiny" class:on={online.notesShown} aria-label="Comments" aria-pressed={online.notesShown} title="Comments. Press C to leave one" onclick={notes}><Icon name="comment" /></button>{/if}{/if}
  </div>
{/snippet}
{#snippet whose()}
  <div class="name whose"><b>{editor.doc.name || "Untitled"}</b><span>{online.project?.owner ? `By ${online.project.owner}` : "Shared with you"}</span></div>
{/snippet}
{#snippet who()}{#each faces.slice(0, 4) as p (p.id)}<button class="here" class:on={leader?.user === p.user && !!leader} aria-pressed={leader?.user === p.user && !!leader} aria-label={leader?.user === p.user && leader ? `Stop following ${p.name}` : `Follow ${p.name}`} title={online.followed(p) ? `${p.name} is following you` : `Go where ${p.name} goes`} onclick={() => online.follow(leader?.user === p.user ? "" : p.id)}><Face name={p.name} who={p.user ?? p.id} size={36} />{#if online.followed(p)}<i><Icon name="eye" /></i>{/if}</button>{/each}{#if faces.length > 4}<span class="here more">+{faces.length - 4}</span>{/if}{/snippet}
{#snippet play()}
  <button class="btn play" class:main={!editor.playing} onclick={() => { editor.message = ""; editor.playing = !editor.playing; }}>{#if !editor.playing}<Icon name="play" />{/if}{editor.playing ? "Back to editing" : "Play"}</button>
{/snippet}
{#snippet row(icon: IconName, name: string, run: () => unknown)}
  <button onclick={() => { closeMenus(); run(); }}><Icon name={icon} two />{name}</button>
{/snippet}
{#snippet share()}
  <details class="share" bind:this={exportMenu}>
    <summary class="btn">Share</summary>
    <div class="menu">
      {@render row("share", "Share a link…", () => (dialog = "share"))}
      <hr />
      {@render row("life", ".teq file, live", () => run(() => exportTeq(editor.file())))}
      {@render row("image", "PNG picture, 2×", () => run(() => savePicture(editor.alone(), "png")))}
      {@render row("image", "JPG picture, 2×", () => run(() => savePicture(editor.alone(), "jpg")))}
      {@render row("path", "SVG picture", () => run(() => saveSvg(editor.alone())))}
      {@render row("pdf", "PDF", () => run(() => savePdf(editor.alone())))}
      {@render row("download", "Many at once…", () => (dialog = "export"))}
      {@render row("print", "PDF for a print shop…", () => (dialog = "print"))}
      {@render row("video", "Video, GIF or Lottie…", () => (dialog = "video"))}
      {@render row("list", "One for each row of a list…", () => (dialog = "merge"))}
      <hr />
      {@render row("code", "Code for developers…", () => (dialog = "code"))}
    </div>
  </details>
{/snippet}
{#snippet files()}
  <details class="files" bind:this={menu}>
    {#if panels.phone}<summary title="File menu" aria-label="File menu"><Icon name="home" /></summary>{:else}<summary title="File menu" aria-label="File menu"><Mascot /></summary>{/if}
    <div class="menu">
      {#if !claude}{@render row("home", "Your projects", () => { editor.playing = false; editor.choosing = "projects"; })}
      {@render row("file", "New", () => load(JSON.stringify(aBlank("Untitled", 800, 560, "animated"))))}{/if}
      {@render row("layout", "New from a template…", () => { editor.playing = false; editor.choosing = "templates"; })}
      {#if !claude}{@render row("open", "Open…", () => run(open))}{/if}
      {@render row("video", "Open a Lottie file…", () => run(async () => { const [f] = await pickFiles(".lottie,.json"); if (f) await openLottie(new Uint8Array(await f.arrayBuffer())); }))}
      {@render row("save", claude ? "Save now" : "Save .teq file", save)}
      {@render row("history", "History", () => { editor.playing = false; editor.drawer = panels.phone ? "" : editor.drawer; history.open(); })}
      {#if online.talks && online.project}{@render row("comment", "Comments", () => { editor.playing = false; notes(); })}{/if}
      {#if online.signedIn}{@render row("user", "Google Drive…", () => (dialog = "account"))}{:else if online.able}{@render row("user", "Use Google Drive…", () => (signing = true))}{/if}
      {#if desktop}{@render row("save", "Save as…", () => run(() => saveTeq(editor.file(), true)))}{/if}
      {#if !editor.simple && !desktop}{@render row("plug", "Plugins…", () => { editor.playing = false; dialog = "plugins"; })}{/if}
      {#if panels.phone}<hr />{@render row("sliders", editor.simple ? "Switch to Pro" : "Switch to Simple", () => editor.setSimple(!editor.simple))}{@render row(LOOK_ICONS[worn], `Look: ${LOOKS[worn][1]}`, turnLook)}{@render row("size", `Size: ${size.name}`, nextSize)}
      {:else if panels.changed}<hr />{@render row("undo", "Put panels back", () => panels.reset())}{/if}
      <hr />
      {@render row("select", "Example: mascot", () => load(blob))}
      {@render row("button", "Example: shy Delete button", () => load(shy))}
      <hr />
      {#each [["More examples", "https://teqli.teqpace.com/examples/", "star"], ["Guide", "https://teqli.teqpace.com/docs/", "book"], ["Source on GitHub", "https://github.com/teqpace-services/teqli", "branch"]] as const as [label, url, icon]}
        <a href={url} target="_blank" rel="noreferrer" onclick={(e) => { closeMenus(); if (desktop) { e.preventDefault(); run(() => desktop!("open_link", { url })); } }}><Icon name={icon} two />{label}</a>
      {/each}
    </div>
  </details>
{/snippet}

<style>
  .saved { color: var(--muted); font-size: 0.8125rem; white-space: nowrap; }
  .opening { position: fixed; inset: 0; z-index: 45; display: grid; place-items: center; background: var(--ground); color: var(--muted); font-weight: 600; }
  .faces { position: absolute; top: calc(var(--edge) + 0.5rem); right: calc(var(--edge) + 20.75rem); display: flex; z-index: 2; } .with { position: absolute; top: calc(var(--edge) + 0.375rem); left: 50%; translate: -50% 0; z-index: 4; display: flex; align-items: center; gap: 0.625rem; background: var(--on); color: var(--on-ink); font-weight: 600; border-radius: 2rem; padding: 0.375rem 0.375rem 0.375rem 0.5rem; box-shadow: 0 0.75rem 1.5rem -0.75rem rgb(35 23 51 / 0.7); white-space: nowrap; } .with button { border: 0; border-radius: 2rem; min-height: 2rem; padding: 0 0.875rem; font-weight: 600; color: inherit; background: color-mix(in srgb, currentColor 18%, transparent); } .with button:hover { background: color-mix(in srgb, currentColor 28%, transparent); }
  button.here { position: relative; border: 0; padding: 0; background: none; } button.here:hover { z-index: 1; } button.here.on { z-index: 1; box-shadow: 0 0 0 2px var(--stage), 0 0 0 5px var(--accent); } .here i { position: absolute; right: -0.25rem; bottom: -0.25rem; width: 1.125rem; height: 1.125rem; border-radius: 50%; display: grid; place-items: center; background: var(--on); color: var(--on-ink); } .here i :global(svg) { width: 0.75rem; height: 0.75rem; }
  .here { display: grid; place-items: center; border-radius: 50%; box-shadow: 0 0 0 2px var(--stage); } .here + .here { margin-left: -0.625rem; } .more { width: 2.25rem; height: 2.25rem; background: var(--soft); color: var(--bright); font-size: 0.75rem; font-weight: 700; }
  .again { white-space: nowrap; border: 0; background: none; padding: 0; text-align: left; font: inherit; font-size: 0.8125rem; font-weight: 700; color: var(--link); } .again:hover { text-decoration: underline; }
  .isle.visiting.visiting { width: auto; max-width: 30rem; gap: 0.625rem; } .mark { border: 0; background: none; padding: 0 0.25rem; } .mark :global(svg) { height: 2.25rem; width: auto; display: block; } .role { display: inline-flex; align-items: center; gap: 0.375rem; background: var(--soft); border-radius: 2rem; padding: 0.3125rem 0.75rem; font-size: 0.8125rem; font-weight: 600; color: var(--bright); white-space: nowrap; } .role :global(svg) { width: 1rem; height: 1rem; }
  .whose.whose { flex: none; max-width: 14rem; } .whose b { font: 700 1.0625rem/1.25 var(--head); color: var(--bright); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .whose.whose span { padding: 0; }
  .pill { position: absolute; bottom: 1rem; left: 50%; translate: -50% 0; display: flex; align-items: center; gap: 0.75rem; padding: 0.5rem 0.5rem; border-radius: 2rem; background: var(--dialog); box-shadow: 0 0 0 1px var(--line), var(--shadow); white-space: nowrap; z-index: 3; } .pill > span { padding-left: 0.75rem; } .pill .btn { display: inline-flex; align-items: center; justify-content: center; gap: 0.4375rem; border-radius: 2rem; }
  @media (max-width: 860px) { .pill { gap: 0.375rem; } .pill .btn { min-height: 2.75rem; } }
  .app { height: 100%; display: flex; gap: 0.75rem; padding: 0.75rem; background: var(--ground); }
  main { flex: 1 1 0; position: relative; overflow: hidden; border-radius: 1.5rem; background: var(--stage); min-width: 0; min-height: 0; }

  .rail { flex: none; width: 4.5rem; background: var(--menu); border-radius: 1.625rem; padding: 0.75rem 0.3125rem 0.5rem; display: flex; flex-direction: column; align-items: center; gap: 0.25rem; z-index: 6; }
  .files summary { flex-direction: column; padding: 0.25rem 0.75rem 0.625rem; border-radius: 1.125rem; }
  .rail summary:hover :global(svg) { transform: scale(1.06) rotate(-4deg); }
  .rail summary :global(svg) { transition: transform 0.3s cubic-bezier(0.2, 2, 0.4, 1); }
  .drawers { display: contents; }
  .item { border: 0; background: none; width: 3.875rem; height: 3.875rem; padding: 0; border-radius: 1.0625rem; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 0.1875rem; font-size: 0.7188rem; font-weight: 600; color: var(--muted); transition: background 0.15s, color 0.15s; }
  .item:hover { color: var(--bright); }
  .item:hover :global(svg) { transform: translateY(-2px); }
  .item :global(svg) { transition: transform 0.25s cubic-bezier(0.2, 2, 0.4, 1); }
  .item[aria-selected="true"] { background: var(--soft); color: var(--bright); font-weight: 700; }
  .look { margin-top: auto; }

  .isle { position: absolute; top: var(--edge); height: 3.625rem; display: flex; align-items: center; gap: 0.375rem; padding: 0 0.5625rem; border-radius: 1.25rem; background: var(--dialog); box-shadow: 0 0 0 1px var(--line), var(--shadow); z-index: 4; }
  .isle.left { left: var(--edge); width: 15.875rem; padding-left: 0.5625rem; }
  .isle.right { right: var(--edge); min-width: 0; justify-content: space-between; }
  .isle.right:has(.switch) { width: 19.875rem; }
  .isle .btn { min-height: 2.5rem; padding: 0 1rem; }
  .isle .btn:not(.play) :global(svg) { margin-right: 0.4375rem; }
  .isle > .btn:not(.play) { display: inline-flex; align-items: center; }
  .play { display: inline-flex; align-items: center; gap: 0.4375rem; padding: 0 1.125rem 0 0.8125rem !important; font-weight: 700; }
  .play:not(.main) { background: var(--on); color: var(--on-ink); padding: 0 1.125rem !important; }
  .play:not(.main):hover { background: var(--on) !important; filter: brightness(1.12); }
  .play :global(svg) { width: 1.125rem; height: 1.125rem; }
  .name { display: grid; flex: 1; min-width: 0; }
  .name span { color: var(--muted); font-size: 0.75rem; line-height: 1.25; padding-left: 0.4375rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .title { width: 100%; font: 700 1.0625rem/1.2 var(--head); letter-spacing: -0.015em; color: var(--bright); background: none; border: 0; border-radius: 0.5rem; padding: 1px 0.4375rem; text-overflow: ellipsis; }
  .title:hover { background: var(--soft); }
  .steps { display: flex; }
  .steps .tiny { width: 2.125rem; height: 2.125rem; color: var(--bright); }
  .steps .tiny:disabled { color: var(--muted); opacity: 0.55; }

  .switch { display: flex; background: var(--menu); border-radius: 62.4375rem; padding: 0.25rem; gap: 2px; }
  .switch button { flex: 1; border: 0; background: none; border-radius: 62.4375rem; padding: 0 0.75rem; min-height: 2rem; font-weight: 600; color: var(--muted); display: flex; align-items: center; justify-content: center; gap: 0.5rem; transition: background 0.15s, color 0.15s; }
  .switch button:hover:not([aria-checked="true"], [aria-selected="true"]) { color: var(--bright); }
  .switch [aria-checked="true"], .switch [aria-selected="true"] { background: var(--on); color: var(--on-ink); }
  .switch i { width: 0.4375rem; height: 0.4375rem; border-radius: 50%; background: var(--accent); box-shadow: 0 0 0 0.1875rem var(--glow); }

  .side { position: absolute; display: flex; flex-direction: column; gap: var(--gap); pointer-events: none; z-index: 3; }
  .side.left { left: var(--edge); top: 5.125rem; bottom: var(--left-foot); align-items: flex-start; }
  .side.right { right: var(--edge); top: 5.125rem; bottom: 5rem; align-items: flex-end; }
  .side.left:has(.slot) { min-width: 15.875rem; } .side.right:has(.slot) { min-width: 19.875rem; }
  .side.free { inset: 0; display: block; }
  .side.bottom { left: var(--edge); right: var(--line-right); bottom: var(--edge); height: var(--line); flex-direction: row; align-items: flex-end; }
  .side.bottom:has(.slot) { height: 15rem; align-items: stretch; }
  .side.over { z-index: 8; }
  .slot { flex: 1 1 12.5rem; min-height: 8.75rem; align-self: stretch; border-radius: 1.25rem; border: 2px dashed var(--accent); background: rgb(255 122 92 / 0.1); display: grid; place-items: center; text-align: center; padding: 0.75rem; color: var(--link); font-weight: 600; max-height: 21.25rem; animation: slot 0.15s ease-out; }
  @keyframes slot { from { opacity: 0; transform: scale(0.96); } }
  .tabs { position: sticky; top: 0; z-index: 3; padding: 0.75rem 0.5rem 0.5rem 0.75rem; background: var(--dialog); display: flex; align-items: center; gap: 0.25rem; }
  .tabs .switch { flex: 1; }

  .zoom { position: absolute; right: 1rem; bottom: var(--zoom-foot); display: flex; align-items: center; gap: 2px; padding: 0.3125rem; border-radius: 1.125rem; background: var(--dialog); box-shadow: 0 0 0 1px var(--line); z-index: 2; }
  .zoom button { border: 0; background: none; border-radius: 0.75rem; height: 2.375rem; color: var(--ink); font-weight: 600; font-variant-numeric: tabular-nums; padding: 0; }
  .zoom .only { width: 2.25rem; display: grid; place-items: center; color: var(--muted); }
  .zoom .only.on { background: var(--softer); color: var(--accent); }
  .zoom .much { min-width: 2.875rem; }
  .zoom :global(svg) { width: 1.1875rem; height: 1.1875rem; }
  .zoom button:hover { background: var(--soft); color: var(--bright); }
  .zoom hr { border: 0; width: 1px; height: 1.375rem; background: var(--line); margin: 0 0.1875rem; }
  .message { position: absolute; left: 50%; bottom: calc(var(--dock-foot) + 4rem); transform: translateX(-50%); background: var(--on); color: var(--on-ink); font-weight: 600; padding: 0.6875rem 1.25rem; border-radius: 1.125rem; max-width: 86%; width: max-content; box-shadow: var(--shadow); animation: pop 0.35s cubic-bezier(0.2, 1.7, 0.4, 1); z-index: 25; display: flex; align-items: center; gap: 0.875rem; }
  .message.above { position: fixed; bottom: 1.75rem; z-index: 60; }
  .message button { font: inherit; color: inherit; background: color-mix(in srgb, currentColor 16%, transparent); border: 0; border-radius: 62.4375rem; padding: 0.3125rem 0.8125rem; margin: -0.25rem -0.625rem -0.25rem 0; cursor: pointer; }
  .message button:hover { background: color-mix(in srgb, currentColor 26%, transparent); }
  .message button:focus-visible { outline: 2px solid currentColor; outline-offset: 2px; }
  @keyframes pop { from { opacity: 0; transform: translateX(-50%) translateY(1rem) scale(0.92); } }

  details { position: relative; }
  summary { list-style: none; cursor: pointer; display: flex; align-items: center; }
  summary::-webkit-details-marker { display: none; }
  .menu { position: absolute; top: 0; left: calc(100% + 0.75rem); width: 16.75rem; max-height: calc(100vh - 3.75rem); overflow: auto; background: var(--dialog); border-radius: 1.25rem; padding: 0.375rem; box-shadow: 0 0 0 1px var(--line), var(--shadow); animation: rise 0.18s ease-out; z-index: 30; }
  @keyframes rise { from { opacity: 0; transform: translateY(-0.5rem); } }
  .share .menu { top: 3.25rem; left: auto; right: -4.375rem; }
  .menu button, .menu a { display: flex; align-items: center; gap: 0.6875rem; width: 100%; text-align: left; border: 0; background: none; padding: 0.4375rem 0.6875rem; border-radius: 0.75rem; color: var(--bright); text-decoration: none; }
  .menu :global(svg) { width: 1.1875rem; height: 1.1875rem; color: var(--steel); flex: none; }
  .menu button:hover, .menu a:hover { background: var(--soft); }
  .menu hr { border: 0; border-top: 1px solid var(--line); margin: 0.3125rem 0.6875rem; }

  @media (max-width: 860px) {
    .app { flex-direction: column; gap: 0.5rem; padding: 0.5rem; }
    .phone { display: flex; align-items: center; gap: 0.375rem; height: 3rem; flex: none; z-index: 7; }
    .phone .gap { flex: 1; } .where { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font: 700 1rem var(--head); }
    .playing-note { flex: 1; color: var(--muted); padding-left: 0.625rem; }
    .phone .btn { min-height: 2.75rem; padding: 0 1.0625rem; }
    .files summary { width: 2.75rem; height: 2.75rem; padding: 0; justify-content: center; border-radius: 0.875rem; color: var(--bright); }
    .files summary :global(svg) { width: 1.3125rem; height: 1.3125rem; }
    .phone .steps .tiny { width: 2.75rem; height: 2.75rem; }
    .phone .menu { top: 3.25rem; left: 0; max-height: 74vh; }
    .phone .share .menu { left: auto; right: -4.375rem; }
    .menu button, .menu a { min-height: 2.75rem; }
    .rail { width: auto; flex-direction: row; padding: 0.3125rem; border-radius: 1.375rem; justify-content: space-around; }
    .item { flex: 1; height: 3.75rem; gap: 2px; }
    .item :global(svg) { width: 1.875rem !important; height: 1.875rem !important; }
    .side.left, .side.right { left: 0; right: 0; top: auto; bottom: 0; height: 64%; align-items: stretch; }
    .looking .side.right { height: 46%; }
    .side.free, .side.bottom { display: none; }
  }
</style>
