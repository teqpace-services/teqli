<script lang="ts">
  import type { Snippet } from "svelte";
  import Icon from "./Icon.svelte";
  import { type PanelId, panels } from "./panels.svelte";

  /** The top of a floating panel: drag it to move the panel. `below` stays put with it, like a search box. */
  interface Props { title: string; id?: PanelId; children?: Snippet; below?: Snippet }
  const { title, id = "drawer", children, below }: Props = $props();
</script>

<div class="head">
  <div class="line" data-grab title={panels.phone ? undefined : "Drag to move this panel"}>
    <h2>{title}</h2>{@render children?.()}
    {#if !panels.phone}<button class="tiny" aria-label="Fold {title} away" title="Fold this panel away" onclick={() => panels.fold(id)}><Icon name="minus" /></button>{/if}
  </div>
  {@render below?.()}
</div>

<style>
  .head { position: sticky; top: 0; z-index: 3; background: var(--dialog); padding: 0.75rem 0.625rem 0.5rem 0.875rem; }
  .line { display: flex; align-items: center; gap: 2px; min-height: 2.125rem; padding-left: 0.25rem; }
  h2 { font-size: 1.125rem; margin: 0; flex: 1; }
  .head :global(.field) { margin: 0.5rem 0.25rem 0 0; }
  .head :global(.field svg) { width: 1.0625rem; height: 1.0625rem; color: var(--muted); flex: none; }
</style>
