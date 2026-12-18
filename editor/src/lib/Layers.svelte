<script lang="ts">
  import { editor } from "./editor.svelte";
  import Icon from "./Icon.svelte";
  import { find, type TeqNode } from "./model";

  let renaming = $state("");
  const rows = $derived([...(editor.doc.nodes ?? [])].reverse()); // front first, like the stack looks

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
          <button aria-pressed={editor.selection.includes(n.id)} onclick={(e) => editor.select([n.id], e.shiftKey || e.metaKey || e.ctrlKey)}
            ondblclick={() => (renaming = n.id)} onkeydown={(e) => e.key === "F2" && (renaming = n.id)}>
            <Icon name={n.type} /><span>{n.name ?? n.id}</span>
            {#if n.behavior}<i title="Has a behavior" aria-label="Has a behavior"></i>{/if}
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
  li { border-radius: 6px; }
  li:hover { background: var(--field); }
  li.on { background: #dce8f5; }
  button:not(.btn) { display: flex; align-items: center; gap: 8px; width: 100%; border: 0; background: none; padding: 6px 0; text-align: left; }
  button:not(.btn) :global(svg) { width: 15px; height: 15px; flex: none; color: var(--muted); }
  span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; flex: 1; }
  i { width: 7px; height: 7px; border-radius: 50%; background: var(--red); margin-right: 8px; flex: none; }
  input { width: 100%; border: 0; border-radius: 4px; padding: 5px 4px; }
  .hint { padding: 4px 16px; }
</style>
