<script lang="ts">
  import { onMount, type Snippet } from "svelte";
  const { title, close, wide = false, width, children }: { title: string; close: () => void; wide?: boolean; width?: number; children: Snippet } = $props();
  let box: HTMLDialogElement;
  onMount(() => { box.showModal(); return () => box.close(); });
</script>

<dialog bind:this={box} class:wide style:width={width ? `min(${width / 16}rem, 94vw)` : undefined} aria-label={title} oncancel={(e) => { e.preventDefault(); close(); }} onkeydown={(e) => e.stopPropagation()} onclick={(e) => { if (e.target === box) close(); }}>
  <div class="in">
    <header><h2>{title}</h2><button class="btn" onclick={close}>Close</button></header>
    {@render children()}
  </div>
</dialog>

<style>
  dialog { border: 0; border-radius: 1.75rem; padding: 0; width: min(30rem, 94vw); max-height: 88vh; color: var(--ink); background: var(--dialog); box-shadow: 0 0 0 1px var(--line), var(--shadow); }
  dialog.wide { width: min(52.5rem, 94vw); }
  dialog::backdrop { background: var(--scrim); backdrop-filter: blur(0.375rem); }
  dialog[open] { animation: rise 0.28s cubic-bezier(0.2, 1.2, 0.4, 1); }
  @keyframes rise { from { opacity: 0; transform: translateY(0.875rem) scale(0.98); } }
  .in { padding: 1.625rem 1.75rem 1.75rem; }
  header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 1.125rem; }
  h2 { font-size: 1.5rem; margin: 0; }
</style>
