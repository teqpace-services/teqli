<script lang="ts">
  import { onMount, untrack } from "svelte";
  import blob from "../../examples/mascot.teq.json?raw";
  import shy from "../../examples/shy-delete.teq.json?raw";
  import BringIn from "./lib/BringIn.svelte";
  import Compare from "./lib/Compare.svelte";
  import { history } from "./lib/history.svelte";
  import HistoryPanel from "./lib/HistoryPanel.svelte";
  import Past from "./lib/Past.svelte";
  import LibraryPage from "./lib/LibraryPage.svelte";
  import StylePage from "./lib/StylePage.svelte";
  import NamePicker from "./lib/NamePicker.svelte";
  import { styler } from "./lib/styler.svelte";
  import CodeDialog from "./lib/CodeDialog.svelte";
  import DesignPanel from "./lib/DesignPanel.svelte";
  import VideoDialog from "./lib/VideoDialog.svelte";
  import Start from "./lib/Start.svelte";
  import TemplatesPanel from "./lib/TemplatesPanel.svelte";
  import LifePanel from "./lib/LifePanel.svelte";
  import Panel from "./lib/Panel.svelte";
  import { EDGE, FOOT, GAP, type PanelId, panels, type Spot } from "./lib/panels.svelte";
  import ColourPicker from "./lib/ColourPicker.svelte";
  import Overview from "./lib/Overview.svelte";
  import PhoneBar from "./lib/PhoneBar.svelte";
  import QuickBar from "./lib/QuickBar.svelte";
  import Thumb from "./lib/Thumb.svelte";
  import { editor, SIMPLE_TOOLS, type Tool } from "./lib/editor.svelte";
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
  let dialog = $state<"" | "video" | "print" | "merge" | "code" | "share" | "plugins">("");
  let plugin = $state.raw<Plugin | null>(null);
  let exportMenu = $state<HTMLDetailsElement>();
  const keys: Record<string, Tool> = { v: "select", h: "hand", r: "rect", o: "ellipse", t: "text", f: "frame", p: "pen", l: "line", y: "polygon", s: "star" };

  const DRAWERS = [["templates", "Templates"], ["layers", "Layers"], ["insert", "Insert"]] as const;
  const NAMES: Record<PanelId, () => string> = { drawer: () => DRAWERS.find(([id]) => id === editor.drawer)?.[1] ?? "Layers", look: () => "Look and Life", past: () => "History", time: () => "Timeline" };
  const LOOK_ICONS = { device: "device", dark: "moon", light: "sun" } as const;
  const turnLook = () => { worn = LOOKS[worn][0]; wear(worn); };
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
  const shown = $derived<PanelId[]>(editor.playing || editor.bare ? [] : [...(editor.drawer && !history.past ? ["drawer" as const] : []), ...(history.shown ? ["past" as const] : !panels.phone || editor.sheet ? ["look" as const] : []), ...(editor.animating && !editor.simple && !panels.phone && !history.past ? ["time" as const] : [])]);
  const on = (at: Spot) => shown.filter((id) => panels.places[id].at === at).sort((a, b) => panels.places[a].order - panels.places[b].order);
  const wide = (at: Spot) => Math.max(0, ...on(at).filter((id) => !panels.places[id].folded).map((id) => panels.places[id].w));
  const line = $derived(on("bottom").some((id) => !panels.places[id].folded) ? Math.min(panels.places.time.h, Math.max(160, panels.area.height - 260)) : 0);
  const lineRight = $derived(wide("right") ? wide("right") + EDGE * 2 : EDGE);
  const room = $derived.by(() => {
    if (panels.phone) return { l: 0, r: 0, t: 0, b: Math.round(panels.area.height * (editor.drawer || editor.sheet || history.shown ? 0.64 : editor.picking ? 0.58 : 0)) || 74, side: 10 };
    if (editor.bare) return { l: 0, r: 0, t: 0, b: 0, side: 40 };
    let l = wide("left") ? wide("left") + EDGE : 0, r = wide("right") ? wide("right") + EDGE : 0;
    if (panels.area.width - l - r < 300) l = 0;
    if (panels.area.width - l - r < 300) r = 0;
    const pills = (at: Spot) => on(at).length > 0 && on(at).every((id) => panels.places[id].folded);
    return { l, r, t: pills("right") || pills("left") ? 122 : 66, b: line ? line + 76 : 60, side: 30 };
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
    editor.drawer = open ? "" : id;
    if (!open && panels.places.drawer.folded) panels.fold("drawer", false);
  }
  function style() { if (editor.styling) return void (editor.styling = false); editor.bare = editor.sheet = editor.choosing = editor.playing = false; editor.library = null; history.close(); if (panels.phone) editor.drawer = ""; styler.open(); }
  function life() { editor.openLife(); }

  onMount(async () => {
    const example = new URLSearchParams(location.search).get("example");
    styler.ready();
    const kept = await editor.restore();
    if (kept) stage?.fit();
    if (example && /^[\w-]+$/.test(example)) {
      window.history.replaceState(null, "", location.pathname); // so a reload keeps what was changed
      const file = await fetch(`../examples/${example}.teq.json`).then((r) => (r.ok ? r.text() : ""), () => "");
      if (file) { await load(file); if (kept) editor.say("Undo brings back the design you were working on."); }
      else editor.say("That example couldn't be loaded.");
    }
    const given = location.hash.slice(1);
    if (given.length > 40) {
      window.history.replaceState(null, "", location.pathname);
      const file = await unpack(given).catch(() => "");
      if (file) { await load(file); if (kept) editor.say("Opened your copy. Undo brings back the design you were working on."); }
      else editor.say("That link is damaged. It may have been cut short.");
    }
    if (!editor.doc.nodes?.length && !kept) { await load(blob); editor.begin(); if (!example) editor.choosing = "projects"; }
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
      await editor.open(json, id);
      workingOn(path);
      stage?.fit();
    } catch (e) {
      editor.say(`That file couldn't be opened: ${e instanceof Error ? e.message : e}`);
    }
  }
  async function openLottie(bytes: Uint8Array) {
    const { doc, skipped } = await readLottie(bytes);
    await editor.open(JSON.stringify(doc));
    workingOn("");
    stage?.fit();
    editor.say(skipped.length ? `Opened. Left out: ${skipped.join(", ")}.` : "Opened. Press Play to see it move.");
  }
  function closeMenus() {
    if (menu) menu.open = false;
    if (exportMenu) exportMenu.open = false;
  }
  const open = async () => { const f = await openFile(); await load(f?.text, f?.path); };
  const save = () => run(async () => { if ((await saveTeq(editor.file())) && desktop) editor.say("Saved."); });
  async function run(job: () => unknown, done = "") {
    closeMenus();
    try {
      await job();
      if (done) editor.say(done);
    } catch (e) {
      editor.say(e instanceof Error ? e.message : String(e));
    }
  }

  const all = commands({
    fit: () => stage?.fit(), zoomTo: () => stage?.zoomTo(), zoomBy: (k) => stage?.zoomBy(k), zoomFull: () => stage?.zoomBy(1 / editor.zoom),
    copy: () => { editor.copy(); navigator.clipboard?.writeText(MARK).catch(() => {}); },
    addPicture: () => run(async () => editor.addFiles(await pickFiles("image/png,image/jpeg,image/webp,image/gif,image/svg+xml,.svg", true))),
    save, open: () => run(open), blank: () => load(JSON.stringify(aBlank("Untitled", 800, 560, "animated"))), dialog: (d) => (dialog = d),
    picture: (type) => run(() => savePicture(editor.alone(), type)), svg: () => run(() => saveSvg(editor.alone())), pdf: () => run(() => savePdf(editor.alone())), style, teq: () => run(() => exportTeq(editor.file())),
  });

  function onkeydown(e: KeyboardEvent) {
    const el = e.target as HTMLElement;
    const inField = !!el.closest?.("input:not([type=checkbox]):not([type=range]), textarea, select");
    const cmd = e.metaKey || e.ctrlKey;
    const k = e.key.toLowerCase();
    const act = (f: () => unknown) => { e.preventDefault(); f(); };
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
      if (stage?.drawing()) return stage.endPen();
      if (editor.tool !== "select") return void (editor.tool = "select");
      if (editor.points) return void (editor.points = "");
      if (editor.inside && editor.leave()) return;
      return editor.select([]);
    }
    if (inField || editor.playing || editor.choosing || (editor.library && k !== "escape")) return;
    if (cmd && e.altKey && e.code === "KeyC") return act(() => editor.copyStyle());
    if (cmd && e.altKey && e.code === "KeyV") return act(() => editor.pasteStyle());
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
    } else if (!editor.playing && !editor.choosing && !dialog && !history.past && !history.pair && !editor.styling && !editor.library) editor.menuAt = { ...at, items: [
      [{ name: editor.bare ? "Show the panels" : "Hide the panels", icon: "focus", keys: "mod \\", run: () => (editor.bare = !editor.bare) }, ...(panels.changed ? [{ name: "Put panels back", icon: "undo" as const, run: () => panels.reset() }] : [])],
      [{ name: "Find anything", icon: "search", keys: "mod K", run: () => (editor.finding = true) }, { name: "Your projects", icon: "home", run: () => (editor.choosing = "projects") }],
    ] };
  }

  // Copying layers also marks the system clipboard, so pasting knows which was copied last.
  const MARK = "Teqli layers";
  const busy = (e: ClipboardEvent) => editor.playing || !!(e.target as Element).closest?.("input, textarea, select") || !!getSelection()?.toString();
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
    if (editor.playing || (e.target as Element).closest?.("input, textarea, select")) return;
    const files = [...(e.clipboardData?.files ?? [])], text = e.clipboardData?.getData("text/plain").trim() ?? "";
    e.preventDefault();
    if (text === MARK) return void editor.paste();
    if (files.length) return void run(() => editor.addFiles(files));
    if (/^(<\?xml[^>]*>\s*)?(<!--[\s\S]*?-->\s*)?<svg[\s>]/i.test(text)) return void run(() => editor.addSvg(text, "SVG"));
  }
</script>

<svelte:window {onkeydown} {oncontextmenu} {oncopy} {oncut} {onpaste} onpointerdown={(e) => { if (!(e.target as Element).closest("details")) closeMenus(); }} />

<div class="app" class:playing={editor.playing}>
  {#if !panels.phone}
    <nav class="rail" aria-label="Menu" inert={!!editor.choosing}>
      {@render files()}
      {#if !editor.playing}{@render drawers()}{/if}
      <button class="item look" aria-label="Look: {LOOKS[worn][1]}" title="Dark, light, or the same as this device" onclick={turnLook}><BlobIcon name={worn} />{LOOKS[worn][1]}</button>
    </nav>
  {:else if !history.past && !history.pair}
    <header class="phone" inert={!!editor.choosing}>
      {#if editor.playing}<span class="playing-note">Playing live. Touch it.</span>{:else}
        {#if editor.many && !editor.overview}<button class="tiny" aria-label="All screens" onclick={() => { editor.select([]); editor.drawer = ""; editor.sheet = false; editor.overview = true; }}><Icon name="layout" /></button>{:else}{@render files()}{/if}
        {@render steps()}
        {#if editor.many}<b class="where">{editor.overview ? editor.doc.name || "Untitled" : editor.nameOf(editor.at)}</b>{:else}<span class="gap"></span>{/if}
        {@render share()}
      {/if}
      {@render play()}
    </header>
  {/if}

  <main bind:this={canvas} inert={!!editor.choosing} style:--left-foot="{line ? line + 28 : FOOT}px" style:--line="{line}px" style:--line-right="{lineRight}px" style:--dock-foot="{line ? line + 26 : 16}px" style:--dock-at={line ? `calc((100% - ${lineRight - EDGE}px) / 2)` : "50%"}
    style:--zoom-foot="{line && lineRight === EDGE ? line + 26 : 16}px" style:--edge="{EDGE}px" style:--gap="{GAP}px" class:looking={!!history.past} class:full={panels.phone && (editor.drawer || editor.sheet || history.shown)}>
    {#if editor.playing}
      <Play />
      {#if !panels.phone}<div class="isle right">{@render play()}</div>{/if}
    {:else}
      <Stage bind:this={stage} />
      {#if over}<Overview />{/if}
      {#if history.past}{#key history.past}<Past past={history.past} left={wide("left") ? wide("left") + EDGE : 0} right={panels.phone ? 0 : wide("right") ? wide("right") + EDGE : 0} foot={panels.phone ? Math.round(panels.area.height * 0.46) : 0} />{/key}{/if}
      {#if history.pair}<Compare />{/if}
      {#if editor.styling}<StylePage />{/if}
      {#if editor.library}<LibraryPage />{/if}
      {#if editor.bare && !panels.phone}
        <div class="isle right"><button class="btn" title="Show the panels ({keyText('mod \\')})" onclick={() => (editor.bare = false)}><Icon name="focus" />Show panels</button>{@render play()}</div>
      {:else}
        {#if !panels.phone && !history.past && !history.pair}
          <div class="isle left">
            <div class="name">
              <input class="title" aria-label="Design name" value={editor.doc.name ?? ""} onchange={(e) => { const name = e.currentTarget.value.trim() || "Untitled"; editor.change((d) => { d.name = name; }); }} />
              <span>{history.from ? `A copy of ${history.from.name}` : editor.pages.length > 1 ? `Page: ${editor.page?.name}` : "Saved on this device"}</span>
            </div>
            {@render steps()}
          </div>
          <div class="isle right">
            <div class="switch" role="radiogroup" aria-label="How much to show">
              {#each [["Simple", true], ["Pro", false]] as const as [name, on]}<button role="radio" aria-checked={editor.simple === on} onclick={() => editor.setSimple(on)}>{name}</button>{/each}
            </div>
            {@render share()}{@render play()}
          </div>
        {/if}
        {#if !panels.moving && !editor.animating && !panels.phone && !history.past && !history.pair}<QuickBar {life} />{/if}
        {#if !over && !history.past && !history.pair && (!panels.phone || (!editor.selection.length && !editor.drawer && !editor.sheet && !history.shown))}<ToolDock />{/if}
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
    {#if !editor.drawer && !editor.sheet && !over && !history.shown && !history.pair && !editor.styling && !editor.library}<PhoneBar {life} />{/if}
    {#if !history.past && !history.pair}<nav class="rail" aria-label="Menu" inert={!!editor.choosing}>{@render drawers()}</nav>{/if}
  {/if}

  {#if dialog === "video"}<VideoDialog close={() => (dialog = "")} />{:else if dialog === "print"}<PrintDialog close={() => (dialog = "")} />{:else if dialog === "merge"}<MergeDialog close={() => (dialog = "")} />{:else if dialog === "share"}<ShareDialog close={() => (dialog = "")} />{:else if dialog === "plugins"}<PluginsDialog close={() => (dialog = "")} run={(p) => { dialog = ""; plugin = p; }} />{:else if dialog === "code"}<CodeDialog close={() => (dialog = "")} />{/if}
  {#if plugin && !editor.playing}{#key plugin}<PluginBox {plugin} close={() => (plugin = null)} />{/key}{/if}
  {#if editor.picking && !editor.playing}{#key editor.picking}<ColourPicker />{/key}{/if}
  {#if editor.follower && !editor.playing}{#key editor.follower}<NamePicker />{/key}{/if}
  {#if editor.menuAt && !editor.playing}{#key editor.menuAt}<ContextMenu {all} {life} />{/key}{/if}
  {#if editor.finding}<Finder {all} load={(doc) => load(JSON.stringify(doc))} />{/if}
  {#snippet message()}
    {#if editor.message}<div class="message" class:above={!!editor.choosing} role="status"><span>{editor.message}</span>{#if editor.offer}<button onclick={() => { const run = editor.offer?.run; editor.message = ""; editor.offer = null; run?.(); }}>{editor.offer.name}</button>{/if}</div>{/if}
  {/snippet}
  {#if editor.choosing}{@render message()}{/if}
  {#if editor.choosing}<Start open={() => run(async () => { const f = await openFile(); if (f) { editor.choosing = false; await load(f.text, f.path); } })} use={async (doc, id) => { editor.choosing = false; await load(JSON.stringify(doc), "", id); }} />{/if}
  {#if history.bringing}{#key history.bringing}<BringIn copy={history.bringing.copy} close={() => (history.bringing = null)} />{/key}{/if}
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
          {#each [["design", "Look"], ["behave", "Life"]] as const as [id, name]}<button role="tab" aria-selected={editor.panel === id} onclick={() => (editor.panel = id)}>{#if id === "behave"}<i></i>{/if}{name}</button>{/each}
        </div>
        {#if !panels.phone}<button class="tiny" aria-label="Fold this panel away" title="Fold this panel away" onclick={() => panels.fold("look")}><Icon name="minus" /></button>{/if}
      </div>
      {#if editor.panel === "design"}<DesignPanel />{:else}<LifePanel />{/if}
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
    {#if !panels.phone}<button class="tiny" class:on={history.shown} aria-label="History" aria-pressed={history.shown} title="History ({keyText('mod alt H')})" onclick={() => history.toggle()}><Icon name="history" /></button>{/if}
  </div>
{/snippet}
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
      {@render row("home", "Your projects", () => { editor.playing = false; editor.choosing = "projects"; })}
      {@render row("file", "New", () => load(JSON.stringify(aBlank("Untitled", 800, 560, "animated"))))}
      {@render row("layout", "New from a template…", () => { editor.playing = false; editor.choosing = "templates"; })}
      {@render row("open", "Open…", () => run(open))}
      {@render row("video", "Open a Lottie file…", () => run(async () => { const [f] = await pickFiles(".lottie,.json"); if (f) await openLottie(new Uint8Array(await f.arrayBuffer())); }))}
      {@render row("save", "Save .teq file", save)}
      {@render row("history", "History", () => { editor.playing = false; editor.drawer = panels.phone ? "" : editor.drawer; history.open(); })}
      {#if desktop}{@render row("save", "Save as…", () => run(() => saveTeq(editor.file(), true)))}{/if}
      {#if !editor.simple && !desktop}{@render row("plug", "Plugins…", () => { editor.playing = false; dialog = "plugins"; })}{/if}
      {#if panels.phone}<hr />{@render row("sliders", editor.simple ? "Switch to Pro" : "Switch to Simple", () => editor.setSimple(!editor.simple))}{@render row(LOOK_ICONS[worn], `Look: ${LOOKS[worn][1]}`, turnLook)}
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
  .app { height: 100%; display: flex; gap: 12px; padding: 12px; background: var(--ground); }
  main { flex: 1 1 0; position: relative; overflow: hidden; border-radius: 24px; background: var(--stage); min-width: 0; min-height: 0; }

  .rail { flex: none; width: 72px; background: var(--menu); border-radius: 26px; padding: 12px 5px 8px; display: flex; flex-direction: column; align-items: center; gap: 4px; z-index: 6; }
  .files summary { flex-direction: column; padding: 4px 12px 10px; border-radius: 18px; }
  .rail summary:hover :global(svg) { transform: scale(1.06) rotate(-4deg); }
  .rail summary :global(svg) { transition: transform 0.3s cubic-bezier(0.2, 2, 0.4, 1); }
  .drawers { display: contents; }
  .item { border: 0; background: none; width: 62px; height: 62px; padding: 0; border-radius: 17px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 3px; font-size: 11.5px; font-weight: 600; color: var(--muted); transition: background 0.15s, color 0.15s; }
  .item:hover { color: var(--bright); }
  .item:hover :global(svg) { transform: translateY(-2px); }
  .item :global(svg) { transition: transform 0.25s cubic-bezier(0.2, 2, 0.4, 1); }
  .item[aria-selected="true"] { background: var(--soft); color: var(--bright); font-weight: 700; }
  .look { margin-top: auto; }

  .isle { position: absolute; top: var(--edge); height: 58px; display: flex; align-items: center; gap: 6px; padding: 0 9px; border-radius: 20px; background: var(--dialog); box-shadow: 0 0 0 1px var(--line), var(--shadow); z-index: 4; }
  .isle.left { left: var(--edge); width: 254px; padding-left: 9px; }
  .isle.right { right: var(--edge); min-width: 0; justify-content: space-between; }
  .isle.right:has(.switch) { width: 318px; }
  .isle .btn { min-height: 40px; padding: 0 16px; }
  .isle .btn:not(.play) :global(svg) { margin-right: 7px; }
  .isle > .btn:not(.play) { display: inline-flex; align-items: center; }
  .play { display: inline-flex; align-items: center; gap: 7px; padding: 0 18px 0 13px !important; font-weight: 700; }
  .play:not(.main) { background: var(--on); color: var(--on-ink); padding: 0 18px !important; }
  .play:not(.main):hover { background: var(--on) !important; filter: brightness(1.12); }
  .play :global(svg) { width: 18px; height: 18px; }
  .name { display: grid; flex: 1; min-width: 0; }
  .name span { color: var(--muted); font-size: 12px; line-height: 1.25; padding-left: 7px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .title { width: 100%; font: 700 17px/1.2 var(--head); letter-spacing: -0.015em; color: var(--bright); background: none; border: 0; border-radius: 8px; padding: 1px 7px; text-overflow: ellipsis; }
  .title:hover { background: var(--soft); }
  .steps { display: flex; }
  .steps .tiny { width: 34px; height: 34px; color: var(--bright); }
  .steps .tiny:disabled { color: var(--muted); opacity: 0.55; }

  .switch { display: flex; background: var(--menu); border-radius: 999px; padding: 4px; gap: 2px; }
  .switch button { flex: 1; border: 0; background: none; border-radius: 999px; padding: 0 12px; min-height: 32px; font-weight: 600; color: var(--muted); display: flex; align-items: center; justify-content: center; gap: 8px; transition: background 0.15s, color 0.15s; }
  .switch button:hover:not([aria-checked="true"], [aria-selected="true"]) { color: var(--bright); }
  .switch [aria-checked="true"], .switch [aria-selected="true"] { background: var(--on); color: var(--on-ink); }
  .switch i { width: 7px; height: 7px; border-radius: 50%; background: var(--accent); box-shadow: 0 0 0 3px var(--glow); }

  .side { position: absolute; display: flex; flex-direction: column; gap: var(--gap); pointer-events: none; z-index: 3; }
  .side.left { left: var(--edge); top: 82px; bottom: var(--left-foot); align-items: flex-start; }
  .side.right { right: var(--edge); top: 82px; bottom: 80px; align-items: flex-end; }
  .side.left:has(.slot) { min-width: 254px; } .side.right:has(.slot) { min-width: 318px; }
  .side.free { inset: 0; display: block; }
  .side.bottom { left: var(--edge); right: var(--line-right); bottom: var(--edge); height: var(--line); flex-direction: row; align-items: flex-end; }
  .side.bottom:has(.slot) { height: 240px; align-items: stretch; }
  .side.over { z-index: 8; }
  .slot { flex: 1 1 200px; min-height: 140px; align-self: stretch; border-radius: 20px; border: 2px dashed var(--accent); background: rgb(255 122 92 / 0.1); display: grid; place-items: center; text-align: center; padding: 12px; color: var(--link); font-weight: 600; max-height: 340px; animation: slot 0.15s ease-out; }
  @keyframes slot { from { opacity: 0; transform: scale(0.96); } }
  .tabs { position: sticky; top: 0; z-index: 3; padding: 12px 8px 8px 12px; background: var(--dialog); display: flex; align-items: center; gap: 4px; }
  .tabs .switch { flex: 1; }

  .zoom { position: absolute; right: 16px; bottom: var(--zoom-foot); display: flex; align-items: center; gap: 2px; padding: 5px; border-radius: 18px; background: var(--dialog); box-shadow: 0 0 0 1px var(--line); z-index: 2; }
  .zoom button { border: 0; background: none; border-radius: 12px; height: 38px; color: var(--ink); font-weight: 600; font-variant-numeric: tabular-nums; padding: 0; }
  .zoom .only { width: 36px; display: grid; place-items: center; color: var(--muted); }
  .zoom .only.on { background: var(--softer); color: var(--accent); }
  .zoom .much { min-width: 46px; }
  .zoom :global(svg) { width: 19px; height: 19px; }
  .zoom button:hover { background: var(--soft); color: var(--bright); }
  .zoom hr { border: 0; width: 1px; height: 22px; background: var(--line); margin: 0 3px; }
  .message { position: absolute; left: 50%; bottom: calc(var(--dock-foot) + 64px); transform: translateX(-50%); background: var(--on); color: var(--on-ink); font-weight: 600; padding: 11px 20px; border-radius: 18px; max-width: 86%; width: max-content; box-shadow: var(--shadow); animation: pop 0.35s cubic-bezier(0.2, 1.7, 0.4, 1); z-index: 25; display: flex; align-items: center; gap: 14px; }
  .message.above { position: fixed; bottom: 28px; z-index: 60; }
  .message button { font: inherit; color: inherit; background: color-mix(in srgb, currentColor 16%, transparent); border: 0; border-radius: 999px; padding: 5px 13px; margin: -4px -10px -4px 0; cursor: pointer; }
  .message button:hover { background: color-mix(in srgb, currentColor 26%, transparent); }
  .message button:focus-visible { outline: 2px solid currentColor; outline-offset: 2px; }
  @keyframes pop { from { opacity: 0; transform: translateX(-50%) translateY(16px) scale(0.92); } }

  details { position: relative; }
  summary { list-style: none; cursor: pointer; display: flex; align-items: center; }
  summary::-webkit-details-marker { display: none; }
  .menu { position: absolute; top: 0; left: calc(100% + 12px); width: 268px; max-height: calc(100vh - 60px); overflow: auto; background: var(--dialog); border-radius: 20px; padding: 6px; box-shadow: 0 0 0 1px var(--line), var(--shadow); animation: rise 0.18s ease-out; z-index: 30; }
  @keyframes rise { from { opacity: 0; transform: translateY(-8px); } }
  .share .menu { top: 52px; left: auto; right: -70px; }
  .menu button, .menu a { display: flex; align-items: center; gap: 11px; width: 100%; text-align: left; border: 0; background: none; padding: 7px 11px; border-radius: 12px; color: var(--bright); text-decoration: none; }
  .menu :global(svg) { width: 19px; height: 19px; color: var(--steel); flex: none; }
  .menu button:hover, .menu a:hover { background: var(--soft); }
  .menu hr { border: 0; border-top: 1px solid var(--line); margin: 5px 11px; }

  @media (max-width: 860px) {
    .app { flex-direction: column; gap: 8px; padding: 8px; }
    .phone { display: flex; align-items: center; gap: 6px; height: 48px; flex: none; z-index: 7; }
    .phone .gap { flex: 1; } .where { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font: 700 16px var(--head); }
    .playing-note { flex: 1; color: var(--muted); padding-left: 10px; }
    .phone .btn { min-height: 44px; padding: 0 17px; }
    .files summary { width: 44px; height: 44px; padding: 0; justify-content: center; border-radius: 14px; color: var(--bright); }
    .files summary :global(svg) { width: 21px; height: 21px; }
    .phone .steps .tiny { width: 44px; height: 44px; }
    .phone .menu { top: 52px; left: 0; max-height: 74vh; }
    .phone .share .menu { left: auto; right: -70px; }
    .menu button, .menu a { min-height: 44px; }
    .rail { width: auto; flex-direction: row; padding: 5px; border-radius: 22px; justify-content: space-around; }
    .item { flex: 1; height: 60px; gap: 2px; }
    .item :global(svg) { width: 30px !important; height: 30px !important; }
    .side.left, .side.right { left: 0; right: 0; top: auto; bottom: 0; height: 64%; align-items: stretch; }
    .looking .side.right { height: 46%; }
    .side.free, .side.bottom { display: none; }
  }
</style>
