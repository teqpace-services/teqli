<script lang="ts">
  import { editor } from "./editor.svelte";
  import Icon from "./Icon.svelte";
  import type { Out, OutKind } from "./model";
  import { another, clear, isPicture, KINDS, only, type Piece, savePieces, TIMES, timesOf } from "./out";
  import { why } from "./server";
  import Section from "./Section.svelte";

  /** How what is picked is saved as pictures, or the screen when nothing is. Kept in the design, so next time is one press. */
  const picked = $derived(editor.selected.filter((n) => !n.part)), screen = $derived(!editor.selected.length);
  const list = $derived((screen ? editor.doc.board.exports : picked[0]?.exports) ?? []);
  const box = $derived(screen ? editor.doc.board : picked[0]?.look), name = $derived(screen ? "this screen" : picked.length > 1 ? `${picked.length} layers` : picked[0]?.name ?? "layer");
  let busy = $state(false);

  function put(next: Out[]) {
    const ids = picked.map((n) => n.id);
    editor.change((d) => { for (const at of screen ? [d.board] : d.nodes!.filter((n) => ids.includes(n.id))) if (next.length) at.exports = next.map((o) => ({ ...o })); else delete at.exports; }, "exports");
  }
  const change = (i: number, by: Partial<Out>) => put(list.map((o, j) => (j === i ? { ...o, ...by } : o)));
  function sized(i: number, v: string) {
    const was = list[i], usual = typeof was.size === "number" && was.end === `@${was.size}x`;
    if (v === "width" || v === "height") return change(i, { size: v === "width" ? { width: Math.round(box!.width) } : { height: Math.round(box!.height) }, ...(usual && { end: "" }) });
    const size = Number(v);
    change(i, { size, ...((usual || !was.end) && { end: size === 1 ? "" : `@${size}x` }) });
  }
  const kindOf = (o: Out) => (typeof (o.size ?? 1) === "number" ? String(o.size ?? 1) : "width" in (o.size as object) ? "width" : "height");
  const pixels = (o: Out) => { const by = timesOf(o, box!); return `${Math.round(box!.width * by).toLocaleString()} × ${Math.round(box!.height * by).toLocaleString()}`; };
  async function save() {
    if (busy) return;
    busy = true;
    try {
      const doc = editor.alone(), pieces: Piece[] = screen ? list.map((out) => ({ name: doc.name ?? "design", doc: doc.board.clear ? clear(doc) : doc, out }))
        : picked.flatMap((n) => { const d = only(doc, [n.id]); return (n.exports ?? list).map((out) => ({ name: n.name ?? "layer", doc: d, out })); });
      const n = await savePieces(pieces, doc.name ?? "design");
      if (n > 1) editor.say(`${n} files saved in one zip.`);
    } catch (e) { editor.say(why(e)); } finally { busy = false; }
  }
</script>

{#if box}
  <Section title="Export" id="export" empty={!list.length}>
    {#snippet actions()}<button class="btn icon" aria-label="Add an export size" title="Add an export size" onclick={() => put([...list, another(list)])}><Icon name="plus" /></button>{/snippet}
    {#each list as o, i (i)}
      <div class="out">
        <label class="field"><select aria-label="Export size {i + 1}" value={kindOf(o)} disabled={!isPicture(o.kind)} onchange={(e) => sized(i, e.currentTarget.value)}>{#each TIMES as t}<option value={String(t)}>{t}×</option>{/each}<option value="width">Width</option><option value="height">Height</option></select></label>
        <label class="field"><select aria-label="Export kind {i + 1}" value={o.kind} onchange={(e) => change(i, { kind: e.currentTarget.value as OutKind })}>{#each KINDS as [id, label]}<option value={id}>{label}</option>{/each}</select></label>
        <label class="field"><input aria-label="Name ending {i + 1}" placeholder="Ending" title="Goes after the name, like @2x" value={o.end ?? ""} onchange={(e) => change(i, { end: e.currentTarget.value.trim() || undefined })} /></label>
        <button class="btn icon" aria-label="Remove export size {i + 1}" title="Remove" onclick={() => put(list.filter((_, j) => j !== i))}><Icon name="trash" /></button>
        {#if isPicture(o.kind) && typeof (o.size ?? 1) !== "number"}{@const way = kindOf(o)}
          <label class="field px"><span>{way === "width" ? "Width" : "Height"}</span><input type="number" min="1" max="16000" aria-label="Export {way} {i + 1} in pixels" value={(o.size as Record<string, number>)[way]} onchange={(e) => { const v = Math.round(+e.currentTarget.value); if (v > 0) change(i, { size: { [way]: Math.min(16000, v) } as Out["size"] }); }} /></label>{/if}
        {#if isPicture(o.kind)}<small>{pixels(o)} pixels</small>{/if}
      </div>
    {/each}
    {#if screen}<label class="row check"><input type="checkbox" checked={!editor.doc.board.clear} onchange={(e) => { const on = e.currentTarget.checked; editor.change((d) => { if (on) delete d.board.clear; else d.board.clear = true; }); }} /> With its background</label>{/if}
    <button class="btn save" disabled={busy} onclick={save}>{busy ? "Saving…" : `Export ${name}`}</button>
  </Section>
{/if}

<style>
  .out { display: grid; grid-template-columns: 1fr 1.1fr 1fr auto; gap: 0.25rem; align-items: center; margin-bottom: 0.5rem; }
  .out .field { min-width: 0; padding-inline: 0.5rem; } .out select, .out input { min-width: 0; width: 100%; }
  small { grid-column: 1 / -1; color: var(--muted); padding-left: 0.25rem; font-variant-numeric: tabular-nums; } .px { grid-column: 1 / -1; }
  .save { width: 100%; margin-top: 0.25rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
</style>
