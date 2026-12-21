<script lang="ts" module>
  const KEY = "teqli.folds";
  let start: Record<string, boolean> = {};
  try { start = JSON.parse(localStorage.getItem(KEY) ?? "{}"); } catch { /* nothing was kept */ }
  /** Which sections are folded. Shared, so one stays folded from layer to layer. */
  const folds = $state(start);
</script>

<script lang="ts">
  import type { Snippet } from "svelte";
  import Icon from "./Icon.svelte";

  /** `folded` is how it starts. `empty` shows only the title and its buttons. */
  interface Props { title: string; id?: string; folded?: boolean; empty?: boolean; actions?: Snippet; children?: Snippet }
  let { title, id = title, folded = false, empty = false, actions, children }: Props = $props();
  const shut = $derived(folds[id] ?? folded);
  function toggle() {
    folds[id] = !shut;
    try { localStorage.setItem(KEY, JSON.stringify(folds)); } catch { /* it just won't be remembered */ }
  }
</script>

<section class="section" class:shut={shut || empty}>
  <div class="top">
    {#if empty}<h2 class="quiet">{title}</h2>
    {:else}<h2><button class="title" aria-expanded={!shut} onclick={toggle}>{title}<Icon name="caret" /></button></h2>{/if}
    {@render actions?.()}
  </div>
  {#if !shut && !empty}{@render children?.()}{/if}
</section>

<style>
  .top { display: flex; align-items: center; gap: 2px; min-height: 1.875rem; margin-bottom: 0.5rem; }
  .shut { padding-block: 0.5rem !important; }
  .shut .top { margin-bottom: 0; }
  h2 { margin: 0 !important; flex: 1; min-width: 0; }
  .quiet { color: var(--muted); }
  .title { border: 0; background: none; padding: 0.25rem 0; display: flex; align-items: center; gap: 0.25rem; width: 100%; text-align: left; font: inherit; letter-spacing: inherit; color: inherit; }
  .title :global(svg) { width: 1rem; height: 1rem; color: var(--muted); opacity: 0; transition: transform 0.15s, opacity 0.15s; }
  .shut .title :global(svg) { transform: rotate(-90deg); opacity: 1; }
  .title:hover :global(svg), .title:focus-visible :global(svg) { opacity: 1; }
</style>
