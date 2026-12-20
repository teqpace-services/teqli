<script lang="ts">
  import { editor, SIMPLE_TOOLS, type Tool } from "./editor.svelte";
  import { pickFiles } from "./files";
  import Icon from "./Icon.svelte";
  import { GROUPS, TOOLS } from "./tools";

  let open = $state("");
  let last = $state<Record<string, Tool>>({});
  const groups = $derived(GROUPS.map(([name, tools]) => [name, editor.simple ? tools.filter((t) => SIMPLE_TOOLS.includes(t)) : tools] as const).filter(([, t]) => t.length));
  // A group's button keeps the tool last used from it.
  $effect(() => { const g = GROUPS.find(([, t]) => t.includes(editor.tool)); if (g) last[g[0]] = editor.tool; });
  const shown = (name: string, tools: readonly Tool[]) => (tools.includes(editor.tool) ? editor.tool : name !== "Select" && tools.includes(last[name]) ? last[name] : tools[0]);
  function use(t: Tool) { editor.tool = t; editor.points = ""; open = ""; }
  async function picture() {
    try { await editor.addFiles(await pickFiles("image/png,image/jpeg,image/webp,image/gif,image/svg+xml,.svg", true)); }
    catch (e) { editor.say(e instanceof Error ? e.message : String(e)); }
  }
</script>

<svelte:window onpointerdown={(e) => { if (!(e.target as Element).closest(".many")) open = ""; }} onkeydowncapture={(e) => { if (e.key === "Escape" && open) { open = ""; e.stopImmediatePropagation(); } }} />

<div class="tools" role="toolbar" aria-label="Tools">
  {#each groups as [name, tools]}
    {@const t = shown(name, tools)}{@const on = editor.tool === t}
    <div class:many={tools.length > 1}>
      <button class="tool" class:on aria-pressed={on} aria-label={TOOLS[t][0]} title="{TOOLS[t][0]} ({TOOLS[t][1]})" onclick={() => use(t)}><Icon name={TOOLS[t][2]} /></button>
      {#if tools.length > 1}
        <button class="caret" aria-label="More: {name.toLowerCase()}" aria-haspopup="menu" aria-expanded={open === name} onclick={() => (open = open === name ? "" : name)}><Icon name="caret" /></button>
        {#if open === name}
          <div class="pop" role="menu" aria-label={name}>
            {#each tools as x}<button role="menuitemradio" aria-checked={editor.tool === x} onclick={() => use(x)}><Icon name={TOOLS[x][2]} /><span>{TOOLS[x][0]}</span><kbd>{TOOLS[x][1]}</kbd></button>{/each}
          </div>
        {/if}
      {/if}
    </div>
  {/each}
  <button class="tool" aria-label="Picture" title="Add a picture or SVG" onclick={picture}><Icon name="image" /></button>
  <hr />
  <button class="tool find" aria-label="Find anything" title="Find and do anything" onclick={() => (editor.finding = true)}><Icon name="search" /></button>
</div>

<style>
  .tools { position: absolute; bottom: var(--dock-foot); left: var(--dock-at); transform: translateX(-50%); display: flex; align-items: center; gap: 3px; padding: 5px; border-radius: 18px; background: var(--dialog); box-shadow: 0 0 0 1px var(--line), var(--shadow); z-index: 3; }
  .tools > div { position: relative; display: flex; }
  .tool { flex: none; width: 38px; height: 38px; border: 0; border-radius: 12px; background: none; color: var(--ink); display: grid; place-items: center; transition: background 0.15s; }
  .tool :global(svg) { width: 21px; height: 21px; transition: transform 0.25s cubic-bezier(0.2, 2, 0.4, 1); }
  .tool:hover { background: var(--soft); color: var(--bright); }
  .tool:hover :global(svg) { transform: translateY(-1px) scale(1.08); }
  .tool.on { background: var(--accent); color: var(--accent-ink); }
  .caret { border: 0; background: none; width: 16px; padding: 0; border-radius: 7px; color: var(--muted); }
  .caret:hover, .caret[aria-expanded="true"] { background: var(--soft); color: var(--bright); }
  .caret :global(svg) { width: 14px; height: 14px; display: block; margin: 0 1px; }
  hr { border: 0; width: 1px; height: 24px; background: var(--line); margin: 0 4px; }
  .pop { position: absolute; bottom: calc(100% + 12px); left: -5px; width: max-content; min-width: 190px; padding: 6px; border-radius: 18px; background: var(--dialog); box-shadow: 0 0 0 1px var(--line), var(--shadow); animation: up 0.16s ease-out; }
  @keyframes up { from { opacity: 0; transform: translateY(6px); } }
  .pop button { display: flex; align-items: center; gap: 10px; width: 100%; border: 0; background: none; border-radius: 11px; padding: 7px 10px; text-align: left; color: var(--bright); }
  .pop button:hover { background: var(--soft); }
  .pop [aria-checked="true"] { background: var(--softer); }
  .pop :global(svg) { width: 18px; height: 18px; color: var(--steel); --second: var(--accent); }
  .pop [aria-checked="true"] :global(svg) { color: var(--accent); }
  .pop span { flex: 1; }
  @media (max-width: 860px) { .tools { bottom: 8px; } .tool { width: 40px; height: 44px; } }
  @media (max-width: 520px) { .tools { gap: 0; padding: 4px; } .tool { width: 38px; } .tool :global(svg) { width: 19px; height: 19px; } .caret { width: 14px; } hr { margin: 0 2px; } }
</style>
