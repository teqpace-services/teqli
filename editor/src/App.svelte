<script lang="ts">
  import { onMount, untrack } from "svelte";
  import blob from "../../examples/mascot.teq.json?raw";
  import shy from "../../examples/shy-delete.teq.json?raw";
  import BehavePanel from "./lib/BehavePanel.svelte";
  import BrandPanel from "./lib/BrandPanel.svelte";
  import CodeDialog from "./lib/CodeDialog.svelte";
  import DesignPanel from "./lib/DesignPanel.svelte";
  import VideoDialog from "./lib/VideoDialog.svelte";
  import Templates from "./lib/Templates.svelte";
  import AlivePanel from "./lib/AlivePanel.svelte";
  import { editor, SIMPLE_TOOLS, type Tool } from "./lib/editor.svelte";
  import { desktop, exportTeq, openFile, pickFiles, savePdf, savePicture, saveSvg, saveTeq, workingOn } from "./lib/files";
  import Icon from "./lib/Icon.svelte";
  import InsertPanel from "./lib/InsertPanel.svelte";
  import Layers from "./lib/Layers.svelte";
  import { blankDoc, holderOf } from "./lib/model";
  import { isLottie, readLottie } from "./lib/lottie-in";
  import MergeDialog from "./lib/MergeDialog.svelte";
  import PluginBox from "./lib/PluginBox.svelte";
  import PluginsDialog from "./lib/PluginsDialog.svelte";
  import type { Plugin } from "./lib/plugins";
  import { unpack } from "./lib/share";
  import ShareDialog from "./lib/ShareDialog.svelte";
  import PrintDialog from "./lib/PrintDialog.svelte";
  import Play from "./lib/Play.svelte";
  import Stage from "./lib/Stage.svelte";
  import TimelineDock from "./lib/TimelineDock.svelte";

  let stage = $state<Stage>();
  let dock = $state<TimelineDock>();
  let menu = $state<HTMLDetailsElement>();
  let dialog = $state<"" | "video" | "print" | "merge" | "code" | "share" | "plugins">("");
  let plugin = $state.raw<Plugin | null>(null);
  let exportMenu = $state<HTMLDetailsElement>();
  const TOOLS: [Tool, string, string][] = [
    ["select", "Select", "V"], ["frame", "Frame", "F"], ["rect", "Rectangle", "R"], ["ellipse", "Ellipse", "O"], ["pen", "Pen", "P"],
    ["line", "Line", "L"], ["arrow", "Arrow", "⇧L"], ["polygon", "Polygon", "Y"], ["star", "Star", "S"], ["text", "Text", "T"],
  ];
  const tools = $derived(editor.simple ? TOOLS.filter(([t]) => SIMPLE_TOOLS.includes(t)) : TOOLS);
  const keys: Record<string, Tool> = { v: "select", r: "rect", o: "ellipse", t: "text", f: "frame", p: "pen", l: "line", y: "polygon", s: "star" };

  onMount(async () => {
    const example = new URLSearchParams(location.search).get("example");
    const kept = await editor.restore();
    if (kept) stage?.fit();
    if (example && /^[\w-]+$/.test(example)) {
      history.replaceState(null, "", location.pathname); // so a reload keeps what was changed
      const file = await fetch(`../examples/${example}.teq.json`).then((r) => (r.ok ? r.text() : ""), () => "");
      if (file) { await load(file); if (kept) editor.say("Undo brings back the design you were working on."); }
      else editor.say("That example couldn't be loaded.");
    }
    const given = location.hash.slice(1);
    if (given.length > 40) {
      history.replaceState(null, "", location.pathname);
      const file = await unpack(given).catch(() => "");
      if (file) { await load(file); if (kept) editor.say("Opened your copy. Undo brings back the design you were working on."); }
      else editor.say("That link is damaged. It may have been cut short.");
    }
    if (!editor.doc.nodes?.length && !kept) await load(blob);
    addEventListener("pagehide", editor.flush);
  });

  $effect(() => { if (editor.refitted) untrack(() => stage?.fit()); });

  async function load(json: string | null | undefined, path = "") {
    closeMenus();
    if (!json) return;
    try {
      const raw = JSON.parse(json);
      if (isLottie(raw)) return await openLottie(new TextEncoder().encode(json));
      await editor.open(json);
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
  const save = () => run(async () => { if ((await saveTeq(editor.doc)) && desktop) editor.say("Saved."); });
  async function run(job: () => unknown, done = "") {
    closeMenus();
    try {
      await job();
      if (done) editor.say(done);
    } catch (e) {
      editor.say(e instanceof Error ? e.message : String(e));
    }
  }

  function onkeydown(e: KeyboardEvent) {
    const el = e.target as HTMLElement;
    const inField = !!el.closest?.("input:not([type=checkbox]):not([type=range]), textarea, select");
    const cmd = e.metaKey || e.ctrlKey;
    const k = e.key.toLowerCase();
    const act = (f: () => unknown) => { e.preventDefault(); f(); };
    if (cmd && k === "s") return act(save);
    if (cmd && k === "o") return act(() => run(open));
    if (cmd && k === "enter") return act(() => (editor.playing = !editor.playing));
    if (k === "escape") {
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
    if (inField || editor.playing || editor.choosing) return;
    if (cmd) {
      if (k === "z") return act(e.shiftKey ? editor.redo : editor.undo);
      if (k === "y") return act(editor.redo);
      if (k === "d") return act(editor.duplicate);
      if (k === "g") return act(() => (e.shiftKey ? editor.ungroup() : editor.group("group")));
      if (k === "a") return act(() => editor.select((editor.doc.nodes ?? []).filter((n) => (holderOf(editor.doc, n)?.id ?? "") === editor.inside).map((n) => n.id)));
      if (k === "=" || k === "+") return act(() => stage?.zoomBy(1.25));
      if (k === "-") return act(() => stage?.zoomBy(0.8));
      if (k === "0") return act(() => stage?.fit());
      return;
    }
    if (k === "enter" && stage?.drawing()) return act(() => stage?.endPen());
    if (k === "delete" || k === "backspace") return act(() => stage?.deletePoint() || editor.remove());
    if (k === "a" && e.shiftKey && !editor.simple) return act(() => editor.addLayout());
    if (k === "l" && e.shiftKey && !editor.simple) return void (editor.tool = "arrow");
    const far = e.shiftKey ? 10 : 1;
    const arrows: Record<string, [number, number]> = { arrowleft: [-far, 0], arrowright: [far, 0], arrowup: [0, -far], arrowdown: [0, far] };
    if (arrows[k] && !el.closest("input")) return act(() => editor.nudge(...arrows[k]));
    if (k === "]") return editor.order("up");
    if (k === "[") return editor.order("down");
    if (keys[k] && !e.altKey && tools.some(([t]) => t === keys[k])) { editor.tool = keys[k]; editor.points = ""; }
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

<svelte:window {onkeydown} {oncopy} {oncut} {onpaste} onpointerdown={(e) => { if (!(e.target as Element).closest("details")) closeMenus(); }} />

<div class="app" class:simple={editor.simple} class:animating={editor.animating && !editor.playing}>
  <header>
    <details bind:this={menu}>
      <summary class="btn"><b>teqli</b></summary>
      <div class="menu">
        <button onclick={() => load(JSON.stringify(blankDoc()))}>New</button>
        <button onclick={() => { closeMenus(); editor.playing = false; editor.choosing = true; }}>New from a template…</button>
        <button onclick={() => run(open)}>Open…</button>
        <button onclick={() => run(async () => { const [f] = await pickFiles(".lottie,.json"); if (f) await openLottie(new Uint8Array(await f.arrayBuffer())); })}>Open a Lottie file…</button>
        <button onclick={save}>Save .teq file</button>
        {#if desktop}<button onclick={() => run(() => saveTeq(editor.doc, true))}>Save as…</button>{/if}
        {#if !editor.simple && !desktop}<button onclick={() => { closeMenus(); editor.playing = false; dialog = "plugins"; }}>Plugins…</button>{/if}
        <hr />
        <button onclick={() => load(blob)}>Example: mascot</button>
        <button onclick={() => load(shy)}>Example: shy Delete button</button>
        <hr />
        {#each [["More examples", "https://teqli.teqpace.com/examples/"], ["Guide", "https://teqli.teqpace.com/docs/"], ["Source on GitHub", "https://github.com/teqpace-services/teqli"]] as [label, url]}
          <a href={url} target="_blank" rel="noreferrer" onclick={(e) => { if (desktop) { e.preventDefault(); run(() => desktop!("open_link", { url })); } }}>{label}</a>
        {/each}
      </div>
    </details>
    <input class="title" aria-label="Design name" value={editor.doc.name ?? ""} onchange={(e) => { const name = e.currentTarget.value.trim() || "Untitled"; editor.change((d) => { d.name = name; }); }} />

    <div class="tools" role="toolbar" aria-label="Tools">
      {#each tools as [tool, name, key]}
        <button class="btn icon" class:on={editor.tool === tool} aria-pressed={editor.tool === tool} aria-label={name} title="{name} ({key})" disabled={editor.playing} onclick={() => (editor.tool = tool)}><Icon name={tool} /></button>
      {/each}
      <span class="gap"></span>
      <button class="btn icon" aria-label="Undo" title="Undo" disabled={!editor.canUndo || editor.playing} onclick={editor.undo}><Icon name="undo" /></button>
      <button class="btn icon" aria-label="Redo" title="Redo" disabled={!editor.canRedo || editor.playing} onclick={editor.redo}><Icon name="redo" /></button>
    </div>

    <div class="mode" role="radiogroup" aria-label="How much to show">
      {#each [["Simple", true], ["Pro", false]] as const as [name, on]}<button role="radio" aria-checked={editor.simple === on} disabled={editor.playing} onclick={() => editor.setSimple(on)}>{name}</button>{/each}
    </div>
    {#if !editor.simple}<button class="btn" class:on={editor.animating} aria-pressed={editor.animating} disabled={editor.playing} onclick={() => editor.animate(!editor.animating)}>Animate</button>{/if}
    <button class="btn play" class:stop={editor.playing} onclick={() => (editor.playing = !editor.playing)}>{editor.playing ? "Back to editing" : "Play"}</button>
    <details class="right" bind:this={exportMenu}>
      <summary class="btn">Export</summary>
      <div class="menu">
        <button onclick={() => { closeMenus(); dialog = "share"; }}>Share a link…</button>
        <hr />
        <button onclick={() => run(() => exportTeq(editor.doc))}>.teq file, live</button>
        <button onclick={() => run(() => savePicture(editor.doc, "png"))}>PNG picture, 2×</button>
        <button onclick={() => run(() => savePicture(editor.doc, "jpg"))}>JPG picture, 2×</button>
        <button onclick={() => run(() => saveSvg(editor.doc))}>SVG picture</button>
        <button onclick={() => run(() => savePdf(editor.doc))}>PDF</button>
        <button onclick={() => { closeMenus(); dialog = "print"; }}>PDF for a print shop…</button>
        <button onclick={() => { closeMenus(); dialog = "video"; }}>Video, GIF or Lottie…</button>
        <button onclick={() => { closeMenus(); dialog = "merge"; }}>One for each row of a list…</button>
        <hr />
        <button onclick={() => { closeMenus(); dialog = "code"; }}>Code for developers…</button>
      </div>
    </details>
  </header>

  {#if !editor.playing && !editor.simple}<aside class="layers"><Layers /></aside>{/if}

  <main class:full={editor.playing}>
    {#if editor.playing}
      <Play />
    {:else}
      <Stage bind:this={stage} />
      <div class="zoom">
        <button class="btn" aria-label="Zoom out" onclick={() => stage?.zoomBy(0.8)}>−</button>
        <button class="btn" title="Fit the board" onclick={() => stage?.fit()}>{Math.round(editor.zoom * 100)}%</button>
        <button class="btn" aria-label="Zoom in" onclick={() => stage?.zoomBy(1.25)}>+</button>
      </div>
    {/if}
    {#if editor.message}<div class="message" role="status">{editor.message}</div>{/if}
  </main>

  {#if !editor.playing}
    <aside class="panel">
      <div class="tabs" role="tablist">
        {#each [["design", "Design"], ["behave", editor.simple ? "Alive" : "Behave"], ["insert", "Insert"], ["brand", "Brand"]] as const as [id, name]}
          <button role="tab" aria-selected={editor.panel === id} onclick={() => (editor.panel = id)}>{name}</button>
        {/each}
      </div>
      {#if editor.panel === "design"}<DesignPanel />{:else if editor.panel === "behave"}{#if editor.simple}<AlivePanel />{:else}<BehavePanel />{/if}{:else if editor.panel === "insert"}<InsertPanel />{:else}<BrandPanel />{/if}
    </aside>
    {#if editor.animating && !editor.simple}<div class="dock"><TimelineDock bind:this={dock} /></div>{/if}
  {/if}
  {#if dialog === "video"}<VideoDialog close={() => (dialog = "")} />{:else if dialog === "print"}<PrintDialog close={() => (dialog = "")} />{:else if dialog === "merge"}<MergeDialog close={() => (dialog = "")} />{:else if dialog === "share"}<ShareDialog close={() => (dialog = "")} />{:else if dialog === "plugins"}<PluginsDialog close={() => (dialog = "")} run={(p) => { dialog = ""; plugin = p; }} />{:else if dialog === "code"}<CodeDialog close={() => (dialog = "")} />{/if}
  {#if plugin && !editor.playing}{#key plugin}<PluginBox {plugin} close={() => (plugin = null)} />{/key}{/if}
  {#if editor.choosing}<Templates use={async (doc) => { editor.choosing = false; await load(JSON.stringify(doc)); }} />{/if}
</div>

<style>
  .app { height: 100%; display: grid; grid-template: 48px minmax(0, 1fr) / 210px minmax(0, 1fr) 296px; }
  .app.animating { grid-template-rows: 48px minmax(0, 1fr) 260px; }
  .app.simple { grid-template-columns: minmax(0, 1fr) 296px; }
  .mode { display: flex; border: 1px solid rgb(255 255 255 / 0.35); border-radius: 6px; overflow: hidden; }
  .mode button { border: 0; background: none; color: #fff; padding: 4px 10px; }
  .mode [aria-checked="true"] { background: #fff; color: var(--navy); font-weight: 600; }
  .dock { grid-column: 1 / -1; min-width: 0; }
  header { grid-column: 1 / -1; display: flex; align-items: center; gap: 8px; padding: 0 10px; background: var(--navy); z-index: 5; }
  header .btn { background: transparent; border-color: transparent; color: #fff; }
  header .btn:hover:not(:disabled), header .btn.on { background: rgb(255 255 255 / 0.16); }
  header .play { background: var(--red); padding-inline: 18px; font-weight: 600; }
  header .play:hover:not(:disabled) { background: #a11c22; }
  header .play.stop { background: #fff; color: var(--navy); }
  header :focus-visible { outline-color: #fff; }
  summary b { font-size: 15px; letter-spacing: -0.02em; }
  .title { color: #fff; background: transparent; border: 1px solid transparent; border-radius: 6px; padding: 5px 8px; width: 170px; min-width: 60px; }
  .title:hover, .title:focus { border-color: rgb(255 255 255 / 0.35); }
  .tools { display: flex; gap: 3px; flex: 1; justify-content: center; }
  .gap { width: 14px; }
  aside { background: var(--panel); overflow: auto; }
  .layers { border-right: 1px solid var(--line); }
  .panel { border-left: 1px solid var(--line); }
  main { position: relative; overflow: hidden; }
  main.full { grid-column: 1 / -1; }
  .tabs { display: flex; position: sticky; top: 0; background: var(--panel); border-bottom: 1px solid var(--line); z-index: 1; padding: 0 8px; }
  .tabs button { flex: 1; border: 0; background: none; padding: 12px 0 10px; border-bottom: 2px solid transparent; color: var(--muted); }
  .tabs [aria-selected="true"] { color: var(--navy); font-weight: 650; border-color: var(--red); }
  .zoom { position: absolute; right: 12px; bottom: 12px; display: flex; gap: 4px; }
  .zoom .btn { min-width: 34px; font-variant-numeric: tabular-nums; }
  .message { position: absolute; left: 50%; bottom: 20px; transform: translateX(-50%); background: var(--navy); color: #fff; padding: 10px 16px; border-radius: 8px; max-width: 80%; }
  details { position: relative; }
  summary { list-style: none; cursor: pointer; display: flex; align-items: center; }
  summary::-webkit-details-marker { display: none; }
  .menu { position: absolute; top: 38px; left: 0; width: 230px; background: var(--panel); border: 1px solid var(--line); border-radius: 8px; padding: 6px; box-shadow: 0 8px 24px rgb(1 27 51 / 0.2); }
  .right .menu { left: auto; right: 0; }
  .menu button, .menu a { display: block; width: 100%; text-align: left; border: 0; background: none; padding: 8px 10px; border-radius: 5px; color: var(--ink); text-decoration: none; }
  .menu button:hover, .menu a:hover { background: var(--field); }
  .menu :focus-visible { outline-color: var(--focus); }
  .menu hr { border: 0; border-top: 1px solid var(--line); margin: 6px 0; }
  @media (max-width: 860px) {
    .app { grid-template: 48px minmax(0, 1fr) 42vh / minmax(0, 1fr); }
    .app.simple { grid-template-columns: minmax(0, 1fr); }
    .layers { display: none; }
    .app.animating { grid-template-rows: 48px minmax(0, 1fr) 26vh 34vh; }
    .tools { overflow-x: auto; }
    .panel { border: 0; border-top: 1px solid var(--line); }
    .title, .gap { display: none; }
    .tools { justify-content: flex-start; gap: 0; }
    header { gap: 4px; padding: 0 4px; }
    header .play { padding-inline: 12px; }
  }
</style>
