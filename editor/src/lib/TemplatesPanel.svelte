<script lang="ts">
  import { editor } from "./editor.svelte";
  import Icon from "./Icon.svelte";
  import type { Doc } from "./model";
  import PanelHead from "./PanelHead.svelte";
  import { pins } from "./pins.svelte";
  import TemplateCard from "./TemplateCard.svelte";
  import { KINDS, matching } from "./template-kinds";

  const { use }: { use: (doc: Doc) => void } = $props();
  let kind = $state("All"), search = $state(""), more = $state(24);
  const found = $derived(pins.first(matching(kind, search), (t) => t.id));
</script>

<PanelHead title="Templates">
  <button class="tiny" aria-label="See them all, bigger" title="See them all, bigger" onclick={() => (editor.choosing = "templates")}><Icon name="focus" /></button>
  {#snippet below()}
    <label class="field"><Icon name="search" /><input type="search" aria-label="Find a template" placeholder="A poster, a badge…" bind:value={search} oninput={() => (more = 24)} /></label>
    <div class="chips" role="group" aria-label="Kind">{#each KINDS as k}<button class="btn" class:on={kind === k} aria-pressed={kind === k} onclick={() => { kind = k; more = 24; }}>{k}</button>{/each}</div>
  {/snippet}
</PanelHead>
<div class="grid">{#each found.slice(0, more) as t (t.id)}<TemplateCard {t} {use} tall={112} />{/each}</div>
{#if !found.length}<p class="hint">Nothing is called that. Try a simpler word.</p>{/if}
{#if found.length > more}<div class="rest"><button class="btn" onclick={() => (more += 40)}>Show more of {found.length}</button></div>{/if}

<style>
  .chips { display: flex; gap: 5px; margin: 10px 4px 2px 0; flex-wrap: wrap; }
  .chips .btn { min-height: 28px; padding: 3px 11px; font-size: 13px; }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(104px, 1fr)); gap: 14px 10px; padding: 4px 14px 18px; }
  .rest { padding: 0 14px 18px; } .hint { padding: 0 18px 18px; }
</style>
