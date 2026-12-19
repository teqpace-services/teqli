<script lang="ts">
  import { ALIVE, type Alive, enliven, iconPresets } from "./alive";
  import { editor } from "./editor.svelte";
  import type { TeqNode } from "./model";

  const { node, full = false }: { node: TeqNode; full?: boolean } = $props();
  const icon = $derived(node.look.icon?.name);
  const forIcon = $derived(icon ? iconPresets(icon) : null);
  const use = (p: Alive) => { editor.change((d) => enliven(d, node.id, p)); editor.say(`${p.name}. Press Play to see it.`); };
  const groups = ["Comes in", "At rest", "Around people"] as const;
</script>

{#snippet list(items: Alive[])}
  {#each items as p (p.id)}<button class="preset" onclick={() => use(p)}><b>{p.name}</b><span>{p.about}</span></button>{/each}
{/snippet}

{#if forIcon}
  {#if forIcon.fits.length}<section class="section"><h2>Made for this icon</h2>{@render list(forIcon.fits)}</section>{/if}
  <section class="section"><details open={!forIcon.fits.length}><summary>{forIcon.fits.length ? "More for icons" : "For icons"}</summary>{@render list(forIcon.rest)}</details></section>
{/if}
{#each full ? groups : groups.slice(0, 2) as g}
  <section class="section"><h2>{g}</h2>{@render list(ALIVE.filter((a) => a.group === g))}</section>
{/each}

<style>
  .preset { display: block; width: 100%; text-align: left; border: 1px solid var(--line); background: none; border-radius: 8px; padding: 8px 12px; margin-top: 6px; }
  .preset:hover { border-color: var(--navy); }
  .preset b { display: block; }
  .preset span { color: var(--muted); }
  summary { cursor: pointer; font-weight: 650; }
</style>
