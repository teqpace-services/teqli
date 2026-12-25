<script lang="ts">
  import Dialog from "./Dialog.svelte";
  import { editor } from "./editor.svelte";
  import type { Doc, Out, OutKind } from "./model";
  import { clear, isPicture, KINDS, only, type Piece, saveBook, savePieces, TIMES } from "./out";
  import { join, partOf, sharedOf } from "./project";
  import { why } from "./server";
  import { pictureOf } from "./still";

  /** Many things saved at once: screens, and every layer that has export sizes. */
  const { close }: { close: () => void } = $props();
  const now = editor.alone(), shared = sharedOf(now), several = editor.many;
  const screens = editor.pages.length && several
    ? editor.pages.flatMap((p) => p.screens.map((id) => ({ id, page: p.name, part: id === now.board.id ? partOf(now) : editor.others[id] }))).filter((s) => s.part)
    : [{ id: now.board.id, page: "", part: partOf(now) }];
  const nameOf = (s: (typeof screens)[number]) => s.part.board.name || editor.doc.name || "Screen";
  const docOf = (s: (typeof screens)[number]) => ({ ...shared, ...s.part }) as Doc;
  const layers = screens.flatMap((s) => (s.part.nodes ?? []).filter((n) => n.exports?.length).map((n) => ({ s, n, key: `${s.id} ${n.id}` })));
  let on = $state<Record<string, boolean>>(Object.fromEntries([...screens.map((s) => [s.id, !layers.length || !!s.part.board.exports]), ...layers.map((l) => [l.key, true])]));
  let kind = $state<OutKind>("png"), size = $state(2), book = $state(false), quality = $state(0.92), done = $state(-1), wrong = $state("");
  const picked = $derived(screens.filter((s) => on[s.id])), parts = $derived(book ? [] : layers.filter((l) => on[l.key]));
  const count = $derived(book ? (picked.length ? 1 : 0) : picked.reduce((n, s) => n + (s.part.board.exports?.length ?? 1), 0) + parts.reduce((n, l) => n + l.n.exports!.length, 0));
  const lossy = $derived(!book && (kind === "jpg" || kind === "webp" || [...picked.flatMap((s) => s.part.board.exports ?? []), ...parts.flatMap((l) => l.n.exports!)].some((o) => o.kind === "jpg" || o.kind === "webp")));
  const all = $derived(screens.every((s) => on[s.id]));
  const project = { shared, pages: editor.pages, parts: Object.fromEntries(screens.map((s) => [s.id, s.part])), home: editor.home };

  async function save() {
    done = 0; wrong = "";
    try {
      if (book) { await saveBook(picked.map(docOf), editor.doc.name ?? "design"); return close(); }
      const many = new Set(picked.map((s) => s.page)).size > 1, usual: Out = { kind, ...(isPicture(kind) && { size, ...(size !== 1 && { end: `@${size}x` }) }) };
      const pieces: Piece[] = [
        ...picked.flatMap((s) => { const d = docOf(s), doc = d.board.clear ? clear(d) : d; return (s.part.board.exports ?? [usual]).map((out) => ({ name: `${many ? `${s.page.replaceAll("/", "-")}/` : ""}${nameOf(s)}`, doc, out })); }),
        ...parts.flatMap((l) => { const doc = only(docOf(l.s), [l.n.id]); return l.n.exports!.map((out) => ({ name: l.n.name ?? "layer", doc, out })); }),
      ];
      await savePieces(pieces, editor.doc.name ?? "design", quality, (k) => (done = k));
      close();
    } catch (e) { wrong = why(e); done = -1; }
  }
</script>

<Dialog title="Export many at once" {close} width={620}>
  <fieldset disabled={done >= 0}>
    {#if screens.length > 1}<label class="row check all"><input type="checkbox" checked={all} onchange={(e) => { for (const s of screens) on[s.id] = e.currentTarget.checked; }} /> All {screens.length} screens</label>{/if}
    <div class="grid">
      {#each screens as s (s.id)}<label class="card"><input type="checkbox" bind:checked={on[s.id]} /><span class="pic"><img alt="" src={pictureOf(project, s.id)} /></span><b>{nameOf(s)}</b></label>{/each}
    </div>
    {#if layers.length && !book}
      <h3>Layers with export sizes</h3>
      {#each layers as l (l.key)}<label class="row check"><input type="checkbox" bind:checked={on[l.key]} /> <span>{l.n.name ?? "Layer"} <small>{l.n.exports!.map((o) => `${o.kind.toUpperCase()}${typeof o.size === "number" && isPicture(o.kind) ? ` ${o.size}×` : ""}`).join(", ")}{several ? ` · ${nameOf(l.s)}` : ""}</small></span></label>{/each}
    {:else if !layers.length}<p class="hint">To have a layer here too, select it and add a size under Export. A name with / in it, like icons/home, makes a folder.</p>{/if}
    <div class="how">
      <label class="field"><span>Screens as</span><select aria-label="Save screens as" value={book ? "book" : kind} onchange={(e) => { book = e.currentTarget.value === "book"; if (!book) kind = e.currentTarget.value as OutKind; }}>{#each KINDS as [id, label]}<option value={id}>{label}</option>{/each}{#if screens.length > 1}<option value="book">One PDF, a page for each</option>{/if}</select></label>
      {#if isPicture(kind) && !book}<label class="field"><span>Size</span><select aria-label="Size of the screens" bind:value={size}>{#each TIMES as t}<option value={t}>{t}×</option>{/each}</select></label>{/if}
      {#if lossy}<label class="field"><span>Quality</span><select aria-label="Quality of JPG and WebP" bind:value={quality}><option value={0.92}>Best</option><option value={0.8}>Good, smaller files</option><option value={0.6}>Smallest files</option></select></label>{/if}
    </div>
  </fieldset>
  {#if wrong}<p class="wrong" role="alert">{wrong}</p>{/if}
  {#if done >= 0}<progress value={done} aria-label="Saving"></progress>{:else}<button class="btn main" disabled={!count} onclick={save}>{count > 1 ? `Export ${count} files` : "Export"}</button>{/if}
</Dialog>

<style>
  fieldset { border: 0; margin: 0; padding: 0; } h3 { font-size: 0.875rem; margin: 1rem 0 0.375rem; } small { color: var(--muted); }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(7.5rem, 1fr)); gap: 0.625rem; max-height: 38vh; overflow: auto; padding: 2px; }
  .card { position: relative; display: grid; gap: 0.375rem; padding: 0.5rem; border-radius: 1.125rem; box-shadow: inset 0 0 0 1px var(--field-line); cursor: pointer; } .card:has(:checked) { box-shadow: inset 0 0 0 2px var(--accent); background: var(--field); } .card:has(:focus-visible) { outline: 2px solid var(--link); }
  .card input { position: absolute; top: 0.75rem; left: 0.75rem; } .card b { font-size: 0.8125rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .pic { display: grid; place-items: center; height: 6.5rem; border-radius: 0.75rem; background: var(--menu); overflow: hidden; } img { max-width: 90%; max-height: 90%; border-radius: 0.25rem; }
  .check { min-height: 2rem; } .all { margin-bottom: 0.5rem; } .how { display: grid; gap: 0.5rem; margin: 1rem 0; } .wrong { color: var(--danger); font-weight: 600; } progress { width: 100%; }
</style>
