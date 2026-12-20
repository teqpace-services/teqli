<script lang="ts">
  import { editor } from "./editor.svelte";
  import Icon from "./Icon.svelte";
  import { still } from "./still";

  /** Choose a screen by its picture, on any page. */
  const { value, not = "", pick }: { value?: string; not?: string; pick: (id: string) => void } = $props();
  let search = $state("");
  const all = $derived(editor.all().filter((p) => p.board.id !== not));
  const shown = $derived(all.filter((p) => `${editor.nameOf(p.board.id)} ${editor.pageOf(p.board.id)?.name}`.toLowerCase().includes(search.trim().toLowerCase())));
</script>

{#if all.length > 6}<label class="field"><Icon name="search" /><input type="search" aria-label="Find a screen" placeholder="Any screen, on any page" bind:value={search} /></label>{/if}
<div class="picks">
  {#each shown as p (p.board.id)}{@const page = editor.pageOf(p.board.id)}
    <button class:on={value === p.board.id} aria-pressed={value === p.board.id} onclick={() => pick(p.board.id)}><span class="pic" style:aspect-ratio="{p.board.width} / {Math.min(p.board.height, p.board.width * 2.2)}">{@html still(p)}</span><b>{editor.nameOf(p.board.id)}</b>{#if page !== editor.page}<small>{page?.name}</small>{/if}</button>
  {:else}<p class="hint">No screen is called that.</p>{/each}
</div>

<style>
  .field { margin-bottom: 8px; } .field :global(svg) { width: 17px; height: 17px; color: var(--muted); }
  .picks { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; max-height: 330px; overflow: auto; padding: 2px; align-items: start; }
  button { border: 0; background: var(--soft); border-radius: 13px; padding: 6px 6px 8px; display: grid; justify-items: center; gap: 3px; min-width: 0; } button:hover { background: var(--softer); }
  .on, .on:hover { box-shadow: 0 0 0 2px var(--accent); background: var(--softer); }
  .pic { display: block; width: 100%; max-height: 124px; border-radius: 7px; overflow: hidden; pointer-events: none; } .pic :global(svg) { display: block; width: 100%; height: auto; }
  b { font-size: 12.5px; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; margin-top: 3px; } small { color: var(--muted); font-size: 11.5px; }
</style>
