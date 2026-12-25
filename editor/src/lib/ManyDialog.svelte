<script lang="ts">
  import { untrack } from "svelte";
  import { having, renamed, swapped } from "./alike";
  import Dialog from "./Dialog.svelte";
  import { editor } from "./editor.svelte";
  import { setLook } from "./compose";
  import { find } from "./model";

  /** Find words and change them, or give many layers new names. */
  let { what, close }: { what: "words" | "names"; close: () => void } = $props();
  let look = $state(""), to = $state(""), exact = $state(false), everywhere = $state(true), pattern = $state(untrack(() => (editor.selected.length ? "{name} #" : "")));
  const parts = $derived(editor.many && everywhere ? [editor.doc, ...Object.values(editor.others)] : [editor.doc]);
  const found = $derived(what === "words" ? parts.map((p) => ({ id: p.board.id, hits: having(p, look, exact) })).filter((p) => p.hits.length) : []);
  const count = $derived(found.reduce((s, p) => s + p.hits.reduce((t, h) => t + h.count, 0), 0));
  const names = $derived(editor.selected.map((n, i) => ({ id: n.id, was: n.name ?? n.type, now: renamed(pattern, i + 1, n.name ?? n.type) })));

  function swap() {
    const times = count, on = new Set(found.map((p) => p.id));
    const job = (d: Parameters<Parameters<typeof editor.change>[0]>[0]) => { if (on.has(d.board.id)) for (const { id } of having(d, look, exact)) setLook(d, [id], { text: swapped(find(d, id)!.look.text!, look, to, exact) }); };
    if (parts.length > 1) editor.changeAll(job); else editor.change(job);
    close(); editor.say(`Changed in ${times} place${times === 1 ? "" : "s"}.`);
  }
  function show() {
    const here = found.find((p) => p.id === editor.doc.board.id) ?? found[0];
    editor.go(here.id); editor.inside = ""; editor.select(here.hits.map((h) => h.id)); close();
  }
  function rename() {
    const list = names;
    editor.change((d) => { for (const x of list) if (x.now) find(d, x.id)!.name = x.now; });
    close(); editor.say(`${list.length} layers have new names.`);
  }
</script>

<Dialog title={what === "words" ? "Find and replace words" : "Rename layers"} {close}>
  {#if what === "words"}
    <form onsubmit={(e) => { e.preventDefault(); if (count) swap(); }}>
      <!-- svelte-ignore a11y_autofocus -->
      <label class="field"><span>Find</span><input aria-label="Find" autofocus bind:value={look} /></label>
      <label class="field"><span>Change to</span><input aria-label="Change to" bind:value={to} /></label>
      <label class="row"><input type="checkbox" bind:checked={exact} /> Capitals have to match</label>
      {#if editor.many}<label class="row"><input type="checkbox" bind:checked={everywhere} /> On every screen</label>{/if}
      <p class="hint" role="status">{!look ? "Type the words to look for." : count ? `Found ${count} time${count === 1 ? "" : "s"}${found.length > 1 ? `, on ${found.length} screens` : ""}.` : "Nothing has those words."}</p>
      <div class="row end"><button type="button" class="btn" disabled={!count} onclick={show}>Select them</button><button class="btn main" disabled={!count}>Change {count || ""} {count === 1 ? "place" : "places"}</button></div>
    </form>
  {:else}
    <form onsubmit={(e) => { e.preventDefault(); if (pattern.trim()) rename(); }}>
      <!-- svelte-ignore a11y_autofocus -->
      <label class="field"><span>New name</span><input aria-label="New name" autofocus bind:value={pattern} /></label>
      <p class="hint"># puts in a number, ## one like 01, and {"{name}"} the name it has now.</p>
      <ul>{#each names.slice(0, 5) as x (x.id)}<li><span>{x.was}</span><b>{x.now || "…"}</b></li>{/each}{#if names.length > 5}<li class="rest">and {names.length - 5} more</li>{/if}</ul>
      <div class="row end"><button class="btn main" disabled={!pattern.trim()}>Rename {names.length}</button></div>
    </form>
  {/if}
</Dialog>

<style>
  form { display: grid; gap: 0.625rem; }
  .end { justify-content: flex-end; margin-top: 0.375rem; }
  .hint { margin: 0; }
  ul { list-style: none; margin: 0; padding: 0.25rem 0.75rem; border-radius: 0.8125rem; background: var(--soft); }
  li { display: flex; gap: 0.75rem; padding: 0.375rem 0; } li + li { border-top: 1px solid var(--line); }
  li span { flex: 1; color: var(--muted); } li span, li b { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .rest { color: var(--muted); }
</style>
