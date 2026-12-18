<script lang="ts">
  import { onMount } from "svelte";
  import blob from "../../examples/mascot.teq.json?raw";
  import shy from "../../examples/shy-delete.teq.json?raw";
  import BehavePanel from "./lib/BehavePanel.svelte";
  import DesignPanel from "./lib/DesignPanel.svelte";
  import { editor, type Tool } from "./lib/editor.svelte";
  import { embedCode, openFile, savePng, saveSvg, saveTeq } from "./lib/files";
  import Icon from "./lib/Icon.svelte";
  import Layers from "./lib/Layers.svelte";
  import { blankDoc } from "./lib/model";
  import Play from "./lib/Play.svelte";
  import Stage from "./lib/Stage.svelte";

  let stage = $state<Stage>();
  let menu = $state<HTMLDetailsElement>();
  let exportMenu = $state<HTMLDetailsElement>();
  const TOOLS: [Tool, string, string][] = [
    ["select", "Select", "V"], ["rect", "Rectangle", "R"], ["ellipse", "Ellipse", "O"], ["text", "Text", "T"],
  ];
  const keys: Record<string, Tool> = { v: "select", r: "rect", o: "ellipse", t: "text" };

  onMount(async () => {
    if (!(await editor.restore())) await load(blob);
    else stage?.fit();
    addEventListener("pagehide", editor.flush);
  });

  async function load(json: string | null) {
    closeMenus();
    if (!json) return;
    try {
      await editor.open(json);
      stage?.fit();
    } catch (e) {
      editor.say(`That file couldn't be opened: ${e instanceof Error ? e.message : e}`);
    }
  }
  function closeMenus() {
    if (menu) menu.open = false;
    if (exportMenu) exportMenu.open = false;
  }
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
    if (cmd && k === "s") return act(() => saveTeq(editor.doc));
    if (cmd && k === "o") return act(async () => load(await openFile()));
    if (cmd && k === "enter") return act(() => (editor.playing = !editor.playing));
    if (k === "escape") {
      if (menu?.open || exportMenu?.open) return closeMenus();
      if (editor.playing) return void (editor.playing = false);
      if (inField) return el.blur();
      editor.tool = "select";
      return editor.select([]);
    }
    if (inField || editor.playing) return;
    if (cmd) {
      if (k === "z") return act(e.shiftKey ? editor.redo : editor.undo);
      if (k === "y") return act(editor.redo);
      if (k === "d") return act(editor.duplicate);
      if (k === "c") return editor.copy();
      if (k === "x") { editor.copy(); return editor.remove(); }
      if (k === "v") return act(editor.paste);
      if (k === "a") return act(() => editor.select((editor.doc.nodes ?? []).map((n) => n.id)));
      if (k === "=" || k === "+") return act(() => stage?.zoomBy(1.25));
      if (k === "-") return act(() => stage?.zoomBy(0.8));
      if (k === "0") return act(() => stage?.fit());
      return;
    }
    if (k === "delete" || k === "backspace") return act(editor.remove);
    const far = e.shiftKey ? 10 : 1;
    const arrows: Record<string, [number, number]> = { arrowleft: [-far, 0], arrowright: [far, 0], arrowup: [0, -far], arrowdown: [0, far] };
    if (arrows[k] && !el.closest("input")) return act(() => editor.nudge(...arrows[k]));
    if (k === "]") return editor.order("up");
    if (k === "[") return editor.order("down");
    if (keys[k] && !e.altKey) editor.tool = keys[k];
  }
</script>

<svelte:window {onkeydown} onpointerdown={(e) => { if (!(e.target as Element).closest("details")) closeMenus(); }} />

<div class="app">
  <header>
    <details bind:this={menu}>
      <summary class="btn"><b>teqli</b></summary>
      <div class="menu">
        <button onclick={() => load(JSON.stringify(blankDoc()))}>New</button>
        <button onclick={async () => load(await openFile())}>Open…</button>
        <button onclick={() => run(() => saveTeq(editor.doc))}>Save .teq file</button>
        <hr />
        <button onclick={() => load(blob)}>Example: mascot</button>
        <button onclick={() => load(shy)}>Example: shy Delete button</button>
        <hr />
        <a href="https://github.com/teqpace-services/teqli" target="_blank" rel="noreferrer">Source on GitHub</a>
      </div>
    </details>
    <input class="title" aria-label="Design name" value={editor.doc.name ?? ""} onchange={(e) => { const name = e.currentTarget.value.trim() || "Untitled"; editor.change((d) => { d.name = name; }); }} />

    <div class="tools" role="toolbar" aria-label="Tools">
      {#each TOOLS as [tool, name, key]}
        <button class="btn icon" class:on={editor.tool === tool} aria-pressed={editor.tool === tool} aria-label={name} title="{name} ({key})" disabled={editor.playing} onclick={() => (editor.tool = tool)}><Icon name={tool} /></button>
      {/each}
      <span class="gap"></span>
      <button class="btn icon" aria-label="Undo" title="Undo" disabled={!editor.canUndo || editor.playing} onclick={editor.undo}><Icon name="undo" /></button>
      <button class="btn icon" aria-label="Redo" title="Redo" disabled={!editor.canRedo || editor.playing} onclick={editor.redo}><Icon name="redo" /></button>
    </div>

    <button class="btn play" class:stop={editor.playing} onclick={() => (editor.playing = !editor.playing)}>{editor.playing ? "Back to editing" : "Play"}</button>
    <details class="right" bind:this={exportMenu}>
      <summary class="btn">Export</summary>
      <div class="menu">
        <button onclick={() => run(() => saveTeq(editor.doc))}>.teq file, live</button>
        <button onclick={() => run(() => savePng(editor.doc))}>PNG picture, 2×</button>
        <button onclick={() => run(() => saveSvg(editor.doc))}>SVG picture</button>
        <hr />
        <button onclick={() => run(() => navigator.clipboard.writeText(embedCode(editor.doc)), "Copied. Put the .teq file next to your page.")}>Copy web page code</button>
      </div>
    </details>
  </header>

  {#if !editor.playing}<aside class="layers"><Layers /></aside>{/if}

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
        {#each [["design", "Design"], ["behave", "Behave"]] as const as [id, name]}
          <button role="tab" aria-selected={editor.panel === id} onclick={() => (editor.panel = id)}>{name}</button>
        {/each}
      </div>
      {#if editor.panel === "design"}<DesignPanel />{:else}<BehavePanel />{/if}
    </aside>
  {/if}
</div>

<style>
  .app { height: 100%; display: grid; grid-template: 48px minmax(0, 1fr) / 210px minmax(0, 1fr) 296px; }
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
    .layers { display: none; }
    .panel { border: 0; border-top: 1px solid var(--line); }
    .title, .gap { display: none; }
    .tools { justify-content: flex-start; gap: 0; }
    header { gap: 4px; padding: 0 4px; }
    header .play { padding-inline: 12px; }
  }
</style>
