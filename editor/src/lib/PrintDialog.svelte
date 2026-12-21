<script lang="ts">
  import { onMount } from "svelte";
  import { bleedMm, checkPrint, coloursOf, pageMm, printSheet } from "../../../bindings/render/print.js";
  import type { InkLook } from "../../../bindings/render/render.js";
  import Dialog from "./Dialog.svelte";
  import { editor } from "./editor.svelte";
  import { keepFile, pickFiles, theRenderer } from "./files";
  import type { Ink } from "./model";

  const { close }: { close: () => void } = $props();
  let marks = $state(true), flat = $state(false), busy = $state(false), shop = $state("");
  let looks = $state<Record<string, InkLook>>({});
  const page = $derived(pageMm(editor.doc)), notes = $derived(checkPrint(editor.doc)), colours = $derived(coloursOf(editor.doc).slice(0, 24));
  const inkOf = (color: string) => editor.doc.inks?.find((i) => i.color === color);
  const mm = (v: number) => +v.toFixed(1);
  const setBoard = (patch: { width?: number; bleed?: number }) => editor.change((d) => { d.board.print = { width: mm(pageMm(d)[0]), ...d.board.print, ...patch }; }, "print size");

  async function look() {
    try {
      const r = await theRenderer(editor.doc);
      looks = Object.fromEntries(r.inks(colours).map((i) => [i.color, i]));
    } catch (e) { editor.say(e instanceof Error ? e.message : String(e)); }
  }
  onMount(() => {
    look();
    // Another print shop's colours are only for this file.
    return () => { if (shop) theRenderer(editor.doc).then((r) => r.setProfile()); };
  });

  function setInk(color: string, patch: Partial<Ink>) {
    const was = inkOf(color) ?? { color, cmyk: looks[color].cmyk };
    editor.change((d) => { d.inks = [...(d.inks ?? []).filter((i) => i.color !== color), { ...was, ...patch, color }]; }, `ink ${color}`);
  }
  const forget = (color: string) => editor.change((d) => { const left = (d.inks ?? []).filter((i) => i.color !== color); if (left.length) d.inks = left; else delete d.inks; });

  async function profile() {
    const [f] = await pickFiles(".icc,.icm");
    if (!f) return;
    try {
      (await theRenderer(editor.doc)).setProfile(new Uint8Array(await f.arrayBuffer()));
      shop = f.name;
      await look();
    } catch (e) { editor.say(e instanceof Error ? e.message : String(e)); }
  }
  async function make() {
    busy = true;
    try {
      const r = await theRenderer(editor.doc);
      await new Promise((f) => setTimeout(f, 30)); // let the button say so first
      const { file, dots } = r.print(printSheet(editor.doc, { marks, flat }));
      await keepFile(editor.doc, "print.pdf", new Blob([file as BlobPart], { type: "application/pdf" }));
      editor.say(dots ? `Saved as one picture at ${dots} dots an inch, because parts of it are see-through.` : "Saved for print.");
      close();
    } catch (e) { editor.say(e instanceof Error ? e.message : String(e)); }
    busy = false;
  }
</script>

<Dialog title="PDF for a print shop" wide {close}>
  <div class="two">
    <section>
      <h3>Page</h3>
      <div class="pair">
        <label class="field"><span>Width</span><input type="number" aria-label="Printed width in millimetres" min="10" max="5000" step="0.1" value={mm(page[0])} onchange={(e) => { const v = +e.currentTarget.value; if (v >= 10 && v <= 5000) setBoard({ width: v }); else e.currentTarget.value = String(mm(page[0])); }} /> mm</label>
        <label class="field"><span>Bleed</span><input type="number" aria-label="Bleed in millimetres" min="0" max="50" step="0.5" value={bleedMm(editor.doc)} onchange={(e) => setBoard({ bleed: Math.min(50, Math.max(0, +e.currentTarget.value || 0)) })} /> mm</label>
      </div>
      <p class="hint">{mm(page[0])} × {mm(page[1])} mm when cut. Whatever touches an edge is carried on into the bleed.</p>
      <label class="tick"><input type="checkbox" bind:checked={marks} /> Crop marks</label>
      <label class="field"><span>Kind</span><select aria-label="Print file kind" value={flat ? "flat" : "new"} onchange={(e) => (flat = e.currentTarget.value === "flat")}><option value="new">PDF/X-4, for most print shops</option><option value="flat">PDF/X-1a, when they ask for it</option></select></label>
      <div class="pair shop"><button class="btn" onclick={profile}>The shop's colour profile…</button>{#if shop}<span>{shop}</span>{/if}</div>
      <p class="hint">Without one, colours are made for coated paper. A print shop can send you its .icc file.</p>
      <h3>Check first</h3>
      {#if notes.length}<ul>{#each notes.slice(0, 8) as n}<li><button class="note" onclick={() => { editor.selection = [n.id]; close(); }}>{n.text}</button></li>{/each}</ul>{#if notes.length > 8}<p class="hint">And {notes.length - 8} more.</p>{/if}
      {:else}<p class="ok">Pictures, text sizes and margins look right.</p>{/if}
    </section>
    <section>
      <h3>Inks</h3>
      <p class="hint">How each colour is mixed, in percent, and how it looks on paper. Type over a number to fix it, or name a ready-mixed ink.</p>
      <div class="inks">
        {#each colours as c (c)}
          {@const own = inkOf(c)}{@const auto = looks[c]}
          <div class="ink">
            <i style="background:linear-gradient(90deg, {c} 50%, {auto?.seen ?? c} 50%)" title="On screen, and on paper"></i>
            {#each ["Cyan", "Magenta", "Yellow", "Black"] as name, i}<input type="number" min="0" max="100" aria-label="{name} in {c}" class:own={!!own} disabled={!auto} value={own?.cmyk[i] ?? auto?.cmyk[i] ?? ""} onchange={(e) => setInk(c, { cmyk: (own?.cmyk ?? auto.cmyk).map((v, j) => (j === i ? Math.min(100, Math.max(0, +e.currentTarget.value || 0)) : v)) as Ink["cmyk"] })} />{/each}
            <input class="spot" aria-label="Ready-mixed ink for {c}" placeholder="Spot ink" disabled={!auto} value={own?.spot ?? ""} onchange={(e) => setInk(c, { spot: e.currentTarget.value.trim() || undefined })} />
            <button class="btn icon" aria-label="Mix {c} by itself again" title="Mix it by itself again" disabled={!own} onclick={() => forget(c)}>↺</button>
          </div>
        {/each}
      </div>
    </section>
  </div>
  <button class="btn main" disabled={busy} onclick={make}>{busy ? "Making it…" : "Save the print file"}</button>
</Dialog>

<style>
  .two { display: grid; grid-template-columns: 1fr 1.15fr; gap: 1.5rem; margin-bottom: 1rem; }
  @media (max-width: 700px) { .two { grid-template-columns: 1fr; } }
  h3 { font-size: 1rem; margin: 0 0 0.5rem; }
  section h3:not(:first-child) { margin-top: 1.125rem; }
  .pair { display: grid; grid-template-columns: 1fr 1fr; gap: 0.625rem; align-items: center; }
  .shop { margin-top: 0.625rem; grid-template-columns: auto 1fr; }
  .shop span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .tick { display: flex; gap: 0.5rem; align-items: center; margin: 0.625rem 0; }
  ul { margin: 0; padding: 0; list-style: none; display: grid; gap: 0.375rem; }
  .note { border: 0; background: var(--warn-soft); color: var(--ink); text-align: left; padding: 0.625rem 0.875rem; border-radius: 0.875rem; width: 100%; font: inherit; cursor: pointer; }
  .note:hover { box-shadow: 0 0 0 1px var(--warn); }
  .ok { color: var(--good); margin: 0; }
  .inks { display: grid; gap: 0.3125rem; max-height: 21.25rem; overflow: auto; }
  .ink { display: grid; grid-template-columns: 2.125rem repeat(4, 2.625rem) 1fr 2rem; gap: 0.25rem; align-items: center; }
  .ink i { height: 1.5rem; border-radius: 0.5rem; }
  .ink input { width: 100%; min-width: 0; padding: 0.3125rem; border: 0; box-shadow: inset 0 0 0 1px var(--field-line); background: var(--field); border-radius: 0.5rem; font: inherit; font-size: 0.75rem; text-align: right; appearance: textfield; }
  .ink input.spot { text-align: left; }
  .ink input.own { font-weight: 700; box-shadow: inset 0 0 0 1.5px var(--link); }
</style>
