<script lang="ts">
  import type { Snippet } from "svelte";
  import { ALIVE, lifeName } from "./alive";
  import { editor } from "./editor.svelte";
  import Icon from "./Icon.svelte";
  import { find } from "./model";
  import Thumb from "./Thumb.svelte";

  /** Who is selected, and how it lives. The same at the top of Look and Life. */
  const { children }: { children?: Snippet } = $props();
  const n = $derived(editor.one);
  const hidden = $derived(editor.selected.every((s) => s.look.opacity === 0)), held = $derived(editor.selected.every((s) => s.lock));
  const life = $derived(!n ? "" : (lifeName(n)));
  const trying = $derived(ALIVE.find((a) => a.id === editor.trying)?.name);
</script>

<header>
  <div class="who">
    {#if n}<span class="pic"><Thumb doc={editor.doc} node={n} size={30} /></span>
      <div class="names"><input aria-label="Name of this layer" value={n.name ?? n.id} onchange={(e) => { const name = e.currentTarget.value.trim(), id = n.id; if (name) editor.change((d) => { find(d, id)!.name = name; }); else e.currentTarget.value = n.name ?? ""; }} />
        <button class="life" class:on={life || trying} title={life ? "See and change how it lives" : "It's still. Give it a life of its own"} onclick={() => (editor.panel = "behave")}><i></i>{trying ? `Trying on ${trying}` : life || "Bring to life"}</button></div>
    {:else}<div class="names"><b>{editor.selected.length} layers</b></div>{/if}
    {#if !editor.simple}<button class="tiny" class:on={held} aria-pressed={held} aria-label="Lock this" title={held ? "Unlock" : "Lock, so clicks go through it"} onclick={() => editor.toggleLock()}><Icon name={held ? "locked" : "unlock"} /></button>{/if}
    <button class="tiny" class:on={hidden} aria-pressed={hidden} aria-label="Hide this" title={hidden ? "Show" : "Hide"} onclick={() => editor.toggleHidden()}><Icon name={hidden ? "shut" : "eye"} /></button>
    <button class="tiny" aria-label="More for this" title="More" onclick={(e) => { const r = e.currentTarget.getBoundingClientRect(); editor.menuAt = { x: r.right - 254, y: r.bottom + 6, under: [] }; }}><Icon name="more" /></button>
  </div>
  {@render children?.()}
</header>

<style>
  header { padding: 4px 12px 8px 16px; }
  .who { display: flex; align-items: center; gap: 2px; }
  .pic { display: grid; }
  .names { flex: 1; min-width: 0; display: grid; justify-items: start; margin-left: 8px; }
  .names input, .names b { width: 100%; min-width: 0; border: 0; background: none; padding: 1px 6px; margin-left: -6px; border-radius: 7px; font: 700 16px/1.3 var(--head); color: var(--bright); text-overflow: ellipsis; }
  .names input:hover { background: var(--soft); }
  .life { display: inline-flex; align-items: center; gap: 7px; border: 0; background: none; padding: 1px 0 1px 3px; font-size: 13px; color: var(--muted); }
  .life:hover { color: var(--link); text-decoration: underline; text-underline-offset: 3px; }
  .life i { width: 7px; height: 7px; border-radius: 50%; background: var(--softer); }
  .life.on i { background: var(--accent); box-shadow: 0 0 0 3px var(--glow); animation: alive 2.6s ease-in-out infinite; }
  @keyframes alive { 50% { transform: scale(0.6); } }
</style>
