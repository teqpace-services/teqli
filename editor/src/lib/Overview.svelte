<script lang="ts">
  import { editor } from "./editor.svelte";
  import Icon from "./Icon.svelte";
  import { nameField, openMenu, pageMenu, pickAll, screenMenu } from "./screen-menu";
  import { still } from "./still";

  /** On a phone: a page's screens laid out to press, with the pages above them. */
  function enter(id: string) { editor.go(id); editor.overview = false; }
</script>

<div class="all">
  <div class="chips" role="tablist" aria-label="Pages">
    {#each editor.pages as p (p.id)}
      {#if editor.naming === p.id}<input use:pickAll aria-label="Page name" value={p.name} {...nameField((v) => editor.renamePage(p.id, v))} />
      {:else}<button role="tab" aria-selected={p === editor.page} onclick={() => editor.goPage(p.id)} oncontextmenu={(e) => openMenu(e, pageMenu(p.id))}>{p.name}</button>{/if}
    {/each}
    <button class="add" aria-label="Add a page" onclick={() => editor.addPage()}><Icon name="plus" /></button>
  </div>
  <div class="grid">
    {#each editor.screens as s (s.board.id)}{@const id = s.board.id}
      <div class="one">
        <button class="pic" class:on={id === editor.at} aria-label="Open {editor.nameOf(id)}" style:aspect-ratio="{s.board.width} / {Math.min(s.board.height, s.board.width * 2.2)}" onclick={() => enter(id)} oncontextmenu={(e) => openMenu(e, screenMenu(id))}>{@html still(s)}</button>
        {#if editor.naming === id}<input use:pickAll aria-label="Screen name" value={editor.nameOf(id)} {...nameField((v) => editor.renameScreen(id, v))} />
        {:else}<button class="told" aria-label="More for {editor.nameOf(id)}" onclick={(e) => openMenu(e, screenMenu(id))}>{#if editor.home === id}<Icon name="home" />{/if}<span>{editor.nameOf(id)}</span><Icon name="more" /></button>{/if}
      </div>
    {/each}
    <button class="pic new" onclick={() => { editor.addScreen(); editor.overview = false; }}><Icon name="plus" /><b>Add</b></button>
  </div>
</div>

<style>
  .all { position: absolute; inset: 0; overflow: auto; padding: 0.625rem 0.75rem 1.5rem; background: var(--ground); z-index: 5; }
  .chips { display: flex; gap: 0.5rem; overflow: auto; margin: 0 -0.75rem 0.875rem; padding: 2px 0.75rem; scrollbar-width: none; }
  .chips button, .chips input { flex: none; border: 0; border-radius: 62.4375rem; min-height: 2.75rem; padding: 0 1.125rem; font-weight: 600; font-size: 0.9375rem; background: var(--soft); color: var(--bright); } .chips input { width: 8.75rem; } .chips [aria-selected="true"] { background: var(--on); color: var(--on-ink); } .chips .add { background: none; padding: 0 0.75rem; }
  .chips :global(svg) { width: 1.3125rem; height: 1.3125rem; display: block; }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(6.5rem, 1fr)); gap: 0.875rem 0.75rem; align-items: start; } .one { min-width: 0; }
  .pic { display: block; width: 100%; padding: 0; border: 0; border-radius: 0.75rem; overflow: hidden; background: var(--soft); } .pic :global(svg) { pointer-events: none; } .pic:not(.new) :global(svg) { display: block; width: 100%; height: auto; } .on { box-shadow: 0 0 0 0.1875rem var(--accent); }
  .new { aspect-ratio: 0.462; background: none; border: 2px solid var(--line); display: grid; place-content: center; justify-items: center; gap: 0.5rem; } .new :global(svg) { width: 1.5rem; height: 1.5rem; color: var(--accent); }
  .told { display: flex; align-items: center; justify-content: center; gap: 0.3125rem; width: 100%; min-height: 2.5rem; border: 0; background: none; padding: 0; font-weight: 600; font-size: 0.8438rem; color: var(--bright); } .told span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .told :global(svg) { width: 0.9375rem; height: 0.9375rem; color: var(--muted); flex: none; }
  .one input { width: 100%; min-height: 2.5rem; border: 0; border-radius: 0.625rem; background: var(--field); text-align: center; }
</style>
