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
  .all { position: absolute; inset: 0; overflow: auto; padding: 10px 12px 24px; background: var(--ground); z-index: 5; }
  .chips { display: flex; gap: 8px; overflow: auto; margin: 0 -12px 14px; padding: 2px 12px; scrollbar-width: none; }
  .chips button, .chips input { flex: none; border: 0; border-radius: 999px; min-height: 44px; padding: 0 18px; font-weight: 600; font-size: 15px; background: var(--soft); color: var(--bright); } .chips input { width: 140px; } .chips [aria-selected="true"] { background: var(--on); color: var(--on-ink); } .chips .add { background: none; padding: 0 12px; }
  .chips :global(svg) { width: 21px; height: 21px; display: block; }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(104px, 1fr)); gap: 14px 12px; align-items: start; } .one { min-width: 0; }
  .pic { display: block; width: 100%; padding: 0; border: 0; border-radius: 12px; overflow: hidden; background: var(--soft); } .pic :global(svg) { pointer-events: none; } .pic:not(.new) :global(svg) { display: block; width: 100%; height: auto; } .on { box-shadow: 0 0 0 3px var(--accent); }
  .new { aspect-ratio: 0.462; background: none; border: 2px solid var(--line); display: grid; place-content: center; justify-items: center; gap: 8px; } .new :global(svg) { width: 24px; height: 24px; color: var(--accent); }
  .told { display: flex; align-items: center; justify-content: center; gap: 5px; width: 100%; min-height: 40px; border: 0; background: none; padding: 0; font-weight: 600; font-size: 13.5px; color: var(--bright); } .told span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .told :global(svg) { width: 15px; height: 15px; color: var(--muted); flex: none; }
  .one input { width: 100%; min-height: 40px; border: 0; border-radius: 10px; background: var(--field); text-align: center; }
</style>
