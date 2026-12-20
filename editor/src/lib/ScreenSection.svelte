<script lang="ts">
  import { editor } from "./editor.svelte";
  import Icon from "./Icon.svelte";
  import { openMenu, screenMenu } from "./screen-menu";
  import Section from "./Section.svelte";

  /** The screen being worked on: its name, where it leads, and what would trip someone up. */
  const board = $derived(editor.doc.board), links = $derived((editor.doc.nodes ?? []).filter((n) => n.link));
  const here = $derived(editor.troubles.filter((t) => t.screen === editor.at)), there = $derived(editor.troubles.length - here.length);
  const phone = $derived(board.width <= 500 && board.height > board.width);
  const usual = $derived(Math.round((board.width * 844) / 390));
  function scrolls(on: boolean) {
    editor.change((d) => {
      const b = d.board;
      if (on) { b.scroll = Math.min(b.height, usual); b.height = Math.max(b.height, Math.round(b.scroll * 1.5)); }
      else { b.height = b.scroll ?? b.height; delete b.scroll; }
    });
  }
</script>

<header>
  <Icon name={board.width > board.height ? "site" : "phone"} />
  <div><input aria-label="Name of this screen" value={editor.nameOf(editor.at)} onchange={(e) => { const v = e.currentTarget.value.trim(); if (v) editor.renameScreen(editor.at, v); else e.currentTarget.value = editor.nameOf(editor.at); }} /><small>Screen, {board.width} × {board.height}</small></div>
  <button class="tiny" aria-label="More for this screen" title="More" onclick={(e) => openMenu(e, screenMenu(editor.at))}><Icon name="more" /></button>
</header>
<Section title="Screen" id="screen">
  <label class="turn"><span>This is where the app opens</span><input type="checkbox" role="switch" checked={editor.home === editor.at} disabled={editor.home === editor.at} onchange={() => editor.setHome(editor.at)} /></label>
  {#if phone}<label class="turn"><span>Taller than the phone: let it scroll</span><input type="checkbox" role="switch" checked={!!board.scroll} onchange={(e) => scrolls(e.currentTarget.checked)} /></label>{/if}
</Section>
<Section title="Leads to" id="leads">
  {#each links as n (n.id)}<button class="lead" onclick={() => { editor.select([n.id]); editor.openLife(); }}><span>{n.look.text || n.name}</span><Icon name="right" /><b>{n.link!.back ? "Back" : editor.nameOf(n.link!.to!)}</b></button>
  {:else}<p class="hint">Nowhere yet. Select a button, then drag the dot beside it onto another screen.</p>{/each}
</Section>
{#if here.length || there}
  <Section title="Worth a look" id="trouble">
    {#each here as t}<button class="warn" onclick={() => { if (t.node) { editor.select([t.node]); editor.openLife(); } }}><Icon name="warn" /><span>{t.text}</span></button>{/each}
    {#if there}<button class="warn" onclick={() => { const t = editor.troubles.find((x) => x.screen !== editor.at)!; editor.go(t.screen); if (t.node) editor.select([t.node]); }}><Icon name="next" /><span>{there} more on other screens. Show me.</span></button>{/if}
  </Section>
{/if}

<style>
  header { display: flex; align-items: center; gap: 12px; padding: 4px 12px 10px 18px; } header > :global(svg) { width: 24px; height: 24px; color: var(--steel); flex: none; }
  header div { flex: 1; min-width: 0; } header input { display: block; width: 100%; border: 0; background: none; border-radius: 7px; padding: 1px 6px; margin-left: -6px; font: 700 16px/1.3 var(--head); color: var(--bright); } header input:hover { background: var(--soft); }
  small { color: var(--muted); font-size: 13px; }
  .lead, .warn { border: 0; display: flex; align-items: center; gap: 9px; width: 100%; text-align: left; border-radius: 11px; padding: 7px 12px; min-height: 36px; background: var(--soft); margin-top: 6px; }
  .lead:hover, .warn:hover { background: var(--softer); } .lead span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .lead b { white-space: nowrap; }
  .lead :global(svg) { width: 17px; height: 17px; color: var(--accent); flex: none; }
  .warn { background: none; padding-left: 4px; align-items: flex-start; } .warn :global(svg) { width: 18px; height: 18px; color: var(--warn); flex: none; }
</style>
