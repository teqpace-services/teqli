<script lang="ts">
  import { colourOf } from "./online.svelte";
  /** Somebody, as their first letter on their own colour. */
  const { name, who = name, size = 32 }: { name: string; who?: string; size?: number } = $props();
</script>

<span class="face" title={name} style:background={colourOf(who)} style:--s="{size / 16}rem">{[...name.trim()][0]?.toUpperCase() ?? "?"}</span>

<style>
  .face { display: inline-grid; place-items: center; flex: none; width: var(--s); height: var(--s); border-radius: 50%; color: #1c1524; font-weight: 700; font-size: calc(var(--s) * 0.42); line-height: 1; user-select: none; }
</style>
