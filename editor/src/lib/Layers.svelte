<script lang="ts">
  import { editor } from "./editor.svelte";
  import Icon from "./Icon.svelte";
  import { find, holderOf, holds, type TeqNode } from "./model";

  let renaming = $state("");
  let closed = $state<string[]>([]);
  /** Front first, like the stack looks, with what's in a group under it. */
  const rows = $derived.by(() => {
    const kids = new Map<string, TeqNode[]>(), out: TeqNode[] = [];
    for (const n of editor.doc.nodes ?? []) {
      const key = holderOf(editor.doc, n)?.id ?? "";
      kids.set(key, [n, ...(kids.get(key) ?? [])]);
    }
    const add = (key: string) => { for (const n of kids.get(key) ?? []) { out.push(n); if (!closed.includes(n.id)) add(n.id); } };
    add("");
    return out;
  });
  const kind = (n: TeqNode) => (n.component ? "component" : n.instance ? "instance" : n.look.icon ? "teqon" : n.type);
  function choose(e: MouseEvent, n: TeqNode) {
    if (!e.shiftKey) editor.inside = holderOf(editor.doc, n)?.id ?? "";
    editor.select([n.id], e.shiftKey || e.metaKey || e.ctrlKey);
  }

  function depth(n: TeqNode) {
    let d = 0;
    for (let p = n.rig && find(editor.doc, n.rig.parent); p && d < 6; p = p.rig && find(editor.doc, p.rig.parent)) d++;
    return d;
  }
  function rename(n: TeqNode, name: string) {
    if (renaming !== n.id) return;
    renaming = "";
    name = name.trim();
    if (name && name !== n.name) editor.change((d) => { find(d, n.id)!.name = name; });
  }
  const focus = (el: HTMLInputElement) => el.select();
</script>

<div class="head">
  <h2>Layers</h2>
  <button class="btn icon" title="Bring forward (])" aria-label="Bring forward" disabled={!editor.selection.length} onclick={() => editor.order("up")}><Icon name="up" /></button>
  <button class="btn icon" title="Send backward ([)" aria-label="Send backward" disabled={!editor.selection.length} onclick={() => editor.order("down")}><Icon name="down" /></button>
</div>
{#if rows.length}
  <ul>
    {#each rows as n (n.id)}
      <li class:on={editor.selection.includes(n.id)} style:padding-left="{8 + depth(n) * 14}px">
        {#if renaming === n.id}
          <!-- svelte-ignore a11y_autofocus -->
          <input aria-label="Layer name" value={n.name ?? n.id} autofocus use:focus onblur={(e) => rename(n, e.currentTarget.value)}
            onkeydown={(e) => { if (e.key === "Enter") rename(n, e.currentTarget.value); if (e.key === "Escape") renaming = ""; }} />
        {:else}
          {#if holds(n)}<button class="fold" class:shut={closed.includes(n.id)} aria-label="{closed.includes(n.id) ? 'Show' : 'Hide'} what's in {n.name}" onclick={() => (closed = closed.includes(n.id) ? closed.filter((c) => c !== n.id) : [...closed, n.id])}><Icon name="down" /></button>{/if}
          <button aria-pressed={editor.selection.includes(n.id)} class:made={n.component || n.instance} onclick={(e) => choose(e, n)}
            ondblclick={() => (renaming = n.id)} onkeydown={(e) => e.key === "F2" && (renaming = n.id)}>
            <Icon name={kind(n)} /><span>{n.name ?? n.id}</span>
            {#if n.behavior || n.tracks}<i title="Alive: has a behavior or keys" aria-label="Alive"></i>{/if}
          </button>
        {/if}
      </li>
    {/each}
  </ul>
{:else}
  <p class="hint">Nothing here yet. Pick a shape above and drag on the canvas.</p>
{/if}

<style>
  .head { display: flex; align-items: center; gap: 4px; padding: 10px 10px 6px 16px; }
  h2 { font-size: 13px; font-weight: 650; margin: 0; flex: 1; }
  ul { list-style: none; margin: 0; padding: 0 8px 12px; }
  li { border-radius: 6px; position: relative; }
  .fold { position: absolute; border: 0; background: none; padding: 7px 2px; margin-left: -8px; width: 16px !important; z-index: 1; opacity: 0.7; }
  .fold :global(svg) { width: 11px !important; height: 11px !important; }
  .fold.shut { transform: rotate(-90deg); }
  .made, .made :global(svg) { color: #7b3fc4 !important; }
  li:has(.fold) button:not(.fold) { padding-left: 10px; }
  li:hover { background: var(--field); }
  li.on { background: #dce8f5; }
  button:not(.btn, .fold) { display: flex; align-items: center; gap: 8px; width: 100%; border: 0; background: none; padding: 6px 0; text-align: left; }
  button:not(.btn, .fold) :global(svg) { width: 15px; height: 15px; flex: none; color: var(--muted); }
  span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; flex: 1; }
  i { width: 7px; height: 7px; border-radius: 50%; background: var(--red); margin-right: 8px; flex: none; }
  input { width: 100%; border: 0; border-radius: 4px; padding: 5px 4px; }
  .hint { padding: 4px 16px; }
</style>
