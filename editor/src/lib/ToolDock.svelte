<script lang="ts">
  import { asks } from "./asks.svelte";
  import { claude } from "./claude";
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
  function use(t: Tool) { asks.stop(); editor.tool = t; editor.points = ""; open = ""; }
  async function picture() {
    try { await editor.addFiles(await pickFiles("image/png,image/jpeg,image/webp,image/gif,image/svg+xml,.svg", true)); }
    catch (e) { editor.say(e instanceof Error ? e.message : String(e)); }
  }
</script>

<svelte:window onpointerdown={(e) => { if (!(e.target as Element).closest(".many")) open = ""; }} onkeydowncapture={(e) => { if (e.key === "Escape" && open) { open = ""; e.stopImmediatePropagation(); } }} />

<div class="tools" role="toolbar" aria-label="Tools">
  {#each groups as [name, tools]}
    {@const t = shown(name, tools)}{@const on = editor.tool === t && !asks.on}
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
  {#if claude}<button class="tool" class:on={asks.on} aria-pressed={asks.on} aria-label="Comment for Claude" title="Comment for Claude: press anything and say what should change (C)" onclick={() => asks.turn()}><Icon name="comment" /></button>{/if}
  <hr />
  <button class="tool find" aria-label="Find anything" title="Find and do anything" onclick={() => (editor.finding = true)}><Icon name="search" /></button>
</div>

<style>
  .tools { position: absolute; bottom: var(--dock-foot); left: var(--dock-at); transform: translateX(-50%); display: flex; align-items: center; gap: 0.1875rem; padding: 0.3125rem; border-radius: 1.125rem; background: var(--dialog); box-shadow: 0 0 0 1px var(--line), var(--shadow); z-index: 3; }
  .tools > div { position: relative; display: flex; }
  .tool { flex: none; width: 2.375rem; height: 2.375rem; border: 0; border-radius: 0.75rem; background: none; color: var(--ink); display: grid; place-items: center; transition: background 0.15s; }
  .tool :global(svg) { width: 1.3125rem; height: 1.3125rem; transition: transform 0.25s cubic-bezier(0.2, 2, 0.4, 1); }
  .tool:hover { background: var(--soft); color: var(--bright); }
  .tool:hover :global(svg) { transform: translateY(-1px) scale(1.08); }
  .tool.on { background: var(--accent); color: var(--accent-ink); }
  .caret { border: 0; background: none; width: 1rem; padding: 0; border-radius: 0.4375rem; color: var(--muted); }
  .caret:hover, .caret[aria-expanded="true"] { background: var(--soft); color: var(--bright); }
  .caret :global(svg) { width: 0.875rem; height: 0.875rem; display: block; margin: 0 1px; }
  hr { border: 0; width: 1px; height: 1.5rem; background: var(--line); margin: 0 0.25rem; }
  .pop { position: absolute; bottom: calc(100% + 0.75rem); left: -0.3125rem; width: max-content; min-width: 11.875rem; padding: 0.375rem; border-radius: 1.125rem; background: var(--dialog); box-shadow: 0 0 0 1px var(--line), var(--shadow); animation: up 0.16s ease-out; }
  @keyframes up { from { opacity: 0; transform: translateY(0.375rem); } }
  .pop button { display: flex; align-items: center; gap: 0.625rem; width: 100%; border: 0; background: none; border-radius: 0.6875rem; padding: 0.4375rem 0.625rem; text-align: left; color: var(--bright); }
  .pop button:hover { background: var(--soft); }
  .pop [aria-checked="true"] { background: var(--softer); }
  .pop :global(svg) { width: 1.125rem; height: 1.125rem; color: var(--steel); --second: var(--accent); }
  .pop [aria-checked="true"] :global(svg) { color: var(--accent); }
  .pop span { flex: 1; }
  @media (max-width: 860px) { .tools { bottom: 0.5rem; } .tool { width: 2.5rem; height: 2.75rem; } }
  @media (max-width: 520px) { .tools { gap: 0; padding: 0.25rem; } .tool { width: 2.375rem; } .tool :global(svg) { width: 1.1875rem; height: 1.1875rem; } .caret { width: 0.875rem; } hr { margin: 0 2px; } }
</style>
