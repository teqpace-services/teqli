<script lang="ts">
  import { editor } from "./editor.svelte";
  import Icon from "./Icon.svelte";
  import type { TokenValue } from "./model";
  import { shownName } from "./style";

  /** The name a layer's letters or shadow follow, or a way to choose one. */
  const { label, prop, value }: { label: string; prop: "words" | "shadow"; value?: TokenValue } = $props();
  const id = $derived(editor.following(prop)), name = $derived(editor.doc.tokens?.find((t) => t.id === id)?.name);
  function open(e: Event & { currentTarget: HTMLElement }) {
    const r = e.currentTarget.getBoundingClientRect();
    editor.follower = { label, prop, x: r.right - 340, y: r.bottom + 6, value, now: id, back: e.currentTarget, pick: (t) => editor.follow(prop, t) };
  }
</script>

<div class="row follow"><span class="name">{label}</span><button class="chip" class:on={!!name} aria-label="{label}: {name ? `follows ${shownName(name)}` : "follow a name"}" onclick={open}>{#if name}<Icon name="follow" />{shownName(name)}{:else}None. Choose a name{/if}</button>{#if name}<button class="tiny" aria-label="Let go of {shownName(name)}" title="Let go, and keep how it looks" onclick={() => editor.follow(prop, "")}><Icon name="minus" /></button>{/if}</div>

<style>
  .follow { gap: 0.5rem; } .name { width: 3.75rem; flex: none; } .chip { min-width: 0; display: inline-flex; align-items: center; gap: 0.4375rem; border: 0; border-radius: 0.625rem; min-height: 1.875rem; padding: 0.25rem 0.6875rem; background: none; color: var(--muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .chip:hover { background: var(--soft); color: var(--bright); } .chip.on { background: var(--softer); color: var(--part); font-weight: 600; } .chip :global(svg) { width: 1rem; flex: none; } .tiny { margin-left: auto; }
</style>
