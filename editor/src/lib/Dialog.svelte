<script lang="ts">
  import { onMount, type Snippet } from "svelte";
  const { title, close, wide = false, children }: { title: string; close: () => void; wide?: boolean; children: Snippet } = $props();
  let box: HTMLDialogElement;
  onMount(() => { box.showModal(); return () => box.close(); });
</script>

<dialog bind:this={box} class:wide aria-label={title} oncancel={(e) => { e.preventDefault(); close(); }} onkeydown={(e) => e.stopPropagation()} onclick={(e) => { if (e.target === box) close(); }}>
  <div class="in">
    <header><h2>{title}</h2><button class="btn" onclick={close}>Close</button></header>
    {@render children()}
  </div>
</dialog>

<style>
  dialog { border: 0; border-radius: 12px; padding: 0; width: min(440px, 94vw); max-height: 88vh; color: var(--ink); box-shadow: 0 20px 60px rgb(1 27 51 / 0.35); }
  dialog.wide { width: min(760px, 94vw); }
  dialog::backdrop { background: rgb(1 27 51 / 0.45); }
  .in { padding: 18px 20px 20px; }
  header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 14px; }
  h2 { font-size: 16px; margin: 0; }
  dialog :global(.btn.main) { background: var(--red); border-color: var(--red); color: #fff; font-weight: 600; }
  dialog :global(.btn.main:hover:not(:disabled)) { background: #a11c22; }
</style>
