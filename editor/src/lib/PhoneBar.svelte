<script lang="ts">
  import { lifeName } from "./alive";
  import { asks } from "./asks.svelte";
  import { claude } from "./claude";
  import { editor } from "./editor.svelte";
  import Icon from "./Icon.svelte";
  import { readableOn } from "./model";

  /** On a phone: what can be done with what's picked, under the canvas. */
  const { life }: { life: () => void } = $props();
  const n = $derived(editor.one), k = $derived(editor.selected[0]?.look);
  const prop = $derived(editor.selected.every((x) => x.type === "text") ? "textColor" as const : "fill" as const);
  const coloured = $derived(editor.selected.some((x) => x.type !== "group" && !x.element && (x.type !== "image" || x.look.icon)));
  function colour() {
    editor.picking = { label: "Colour", x: 0, y: 0, value: () => editor.selected[0]?.look[prop], set: (v) => editor.set(prop === "fill" ? { fill: v, gradient: undefined } : { textColor: v }) };
  }
  function words(text: string) { editor.set(n!.type === "text" ? { text } : { ...(k!.textColor ? {} : { textColor: readableOn(k!.fill), fontWeight: 600 }), text: text || undefined }); }
</script>

{#if k && !asks.on && !asks.open}
  {#if editor.writing && n}
    <div class="bar words"><textarea id="node-text" rows="2" aria-label="Words" value={k.text ?? ""} oninput={(e) => words(e.currentTarget.value)}></textarea><button class="btn" onclick={() => (editor.writing = false)}>Done</button></div>
  {:else}
    <div class="bar" role="toolbar" aria-label="For what's selected">
      {#if n}<button onclick={life}><i class="life" class:still={!lifeName(n)}></i>Life</button>{/if}
      {#if coloured}<button onclick={colour}><i class="dot" style:background={k[prop] ?? "var(--softer)"}></i>Colour</button>{/if}
      {#if n && !["group", "image", "teqon"].includes(n.type)}<button onclick={() => (n.element ? editor.openLook() : editor.write())}><Icon name="text" />Words</button>{/if}
      {#if claude}<button aria-label="Comment for Claude" onclick={() => asks.picked()}><Icon name="comment" />Ask</button>{/if}
      <button onclick={editor.duplicate}><Icon name="copy" />Copy</button>
      <button onclick={editor.remove}><Icon name="trash" />Delete</button>
      <button onclick={() => editor.openLook()}><Icon name="more" />More</button>
    </div>
  {/if}
{/if}

<style>
  .bar { flex: none; display: flex; justify-content: space-around; padding: 0.5rem 0.25rem; border-radius: 1.5rem; background: var(--dialog); box-shadow: 0 0 0 1px var(--line); animation: up 0.18s ease-out; }
  @keyframes up { from { opacity: 0; transform: translateY(0.75rem); } }
  .bar > button:not(.btn) { flex: 1; border: 0; background: none; min-height: 3.5rem; display: grid; justify-items: center; align-content: center; gap: 0.3125rem; padding: 0; font-size: 0.8125rem; font-weight: 600; color: var(--bright); }
  .bar :global(svg), i { width: 1.4375rem; height: 1.4375rem; } i { border-radius: 50%; display: block; }
  .dot { box-shadow: inset 0 0 0 1px rgb(128 110 140 / 0.5); }
  .life { width: 0.8125rem; height: 0.8125rem; margin: 0.3125rem; background: var(--accent); box-shadow: 0 0 0 0.3125rem var(--glow); } .life.still { background: var(--steel); box-shadow: none; }
  .words { gap: 0.5rem; align-items: center; padding: 0.5rem; } .words textarea { font-size: 1rem; resize: none; } .words .btn { min-height: 2.75rem; }
</style>
