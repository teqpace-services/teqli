<script lang="ts">
  import { fieldsOf, fillIn, nameRows, parseTable, type Table } from "../../../bindings/render/merge.js";
  import { printSheet } from "../../../bindings/render/print.js";
  import { documentSvg } from "../../../bindings/web/player.js";
  import Dialog from "./Dialog.svelte";
  import { settle, widthOf } from "./compose";
  import { editor } from "./editor.svelte";
  import { keepFile, pickFiles, pictureBlob, theRenderer } from "./files";
  import { readImage } from "./media";
  import { type Asset, clone, type Doc } from "./model";
  import { zip } from "../../../bindings/render/zip.js";

  const { close }: { close: () => void } = $props();
  const MOST = 1000, print = editor.doc.board.type === "print";
  let text = $state(""), problem = $state(""), table = $state.raw<Table | null>(null), shown = $state(0), kind = $state(print ? "print" : "png"), done = $state(-1);
  let uses = $state<Record<string, string>>({}), pictures = $state.raw(new Map<string, Asset>());
  let stop = false;
  const layers = (editor.doc.nodes ?? []).filter((n) => n.look.text?.trim() || (n.type === "image" && !n.look.icon));

  function readTable(t: string) {
    text = t; problem = ""; table = null; shown = 0;
    if (!t.trim()) return;
    try {
      const got = parseTable(t), known = new Map(got.columns.map((c) => [c.toLowerCase(), c]));
      if (got.rows.length > MOST) throw new Error(`That's ${got.rows.length} rows. Use up to ${MOST} at a time.`);
      table = got;
      // A layer named like a column, or already holding {{Column}}, is matched by itself.
      uses = Object.fromEntries(layers.flatMap((n) => {
        const f = fieldsOf({ nodes: [n] });
        if (f.length) return [];
        const c = known.get((n.name ?? "").toLowerCase()) ?? known.get((n.look.text ?? "").trim().toLowerCase());
        return c ? [[n.id, c]] : [];
      }));
    } catch (e) { problem = (e as Error).message; }
  }
  async function fromFile() { const [f] = await pickFiles(".csv,.tsv,.txt,text/csv"); if (f) readTable(await f.text()); }
  async function addPictures() {
    const next = new Map(pictures);
    try { for (const f of await pickFiles("image/*", true)) next.set(f.name.toLowerCase(), await readImage(f, f.name)); } catch (e) { problem = (e as Error).message; }
    pictures = next;
  }

  const design = $derived.by(() => {
    const d = clone(editor.doc);
    for (const n of d.nodes ?? []) if (uses[n.id]) { if (n.type === "image") n.name = `{{${uses[n.id]}}}`; else n.look.text = `{{${uses[n.id]}}}`; }
    return d;
  });
  const fields = $derived(fieldsOf(design));
  const missing = $derived(table ? fields.filter((f) => !table!.columns.some((c) => c.toLowerCase() === f.toLowerCase())) : []);
  function one(i: number): Doc {
    const d = fillIn(design, table!.rows[i], { measure: widthOf, picture: (name) => pictures.get(name.toLowerCase()) });
    settle(d);
    return d;
  }
  const preview = $derived(table && fields.length ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(documentSvg(one(Math.min(shown, table.rows.length - 1))))}` : "");
  const lost = $derived.by(() => {
    if (!table) return 0;
    const cols = design.nodes!.filter((n) => n.type === "image").flatMap((n) => fieldsOf({ nodes: [n] }));
    return new Set(table.rows.flatMap((r) => cols.map((c) => r[table!.columns.find((x) => x.toLowerCase() === c.toLowerCase()) ?? ""] ?? "").filter((v) => v && !pictures.has(v.toLowerCase())))).size;
  });

  async function make() {
    done = 0; stop = false;
    try {
      const names = nameRows(table!), files: { name: string; bytes: Uint8Array }[] = [], r = kind === "pdf" || kind === "print" ? await theRenderer(editor.doc) : null;
      for (let i = 0; i < names.length; i++) {
        if (stop) { done = -1; return; }
        const d = one(i);
        const bytes = kind === "print" ? r!.print(printSheet(d)).file : kind === "pdf" ? r!.render(documentSvg(d), "pdf") : new Uint8Array(await (await pictureBlob(d, kind as "png")).arrayBuffer());
        files.push({ name: `${names[i]}.${r ? "pdf" : kind}`, bytes });
        done = (i + 1) / names.length;
        await new Promise((f) => setTimeout(f));
      }
      await keepFile(editor.doc, "zip", new Blob([zip(files) as BlobPart], { type: "application/zip" }));
      editor.say(`Saved ${files.length} files in one .zip.`);
      close();
    } catch (e) { problem = e instanceof Error ? e.message : String(e); done = -1; }
  }
</script>

<Dialog title="Make one for each person or thing" wide close={() => { stop = true; close(); }}>
  <div class="two">
    <section>
      <h3>1. The list</h3>
      <p class="hint">Copy cells from Excel or Google Sheets, headings included, and paste them here. Or use a .csv file.</p>
      <textarea rows="5" aria-label="The list" placeholder={"Name\tRole\nAda\tSpeaker\nTobi\tGuest"} value={text} oninput={(e) => readTable(e.currentTarget.value)}></textarea>
      <button class="btn" onclick={fromFile}>Use a .csv file…</button>
      {#if problem}<p class="bad">{problem}</p>{/if}
      {#if table}
        <h3>2. What changes</h3>
        {#each layers as n (n.id)}
          <label class="use"><span>{n.type === "image" ? `Picture: ${n.name}` : n.look.text!.replace(/\s+/g, " ").slice(0, 40)}</span>
            {#if fieldsOf({ nodes: [n] }).length}<em>filled in</em>
            {:else}<select aria-label="Filled from, for {n.look.text ?? n.name}" value={uses[n.id] ?? ""} onchange={(e) => (uses = { ...uses, [n.id]: e.currentTarget.value })}><option value="">Stays the same</option>{#each table.columns as c}<option>{c}</option>{/each}</select>{/if}</label>
        {:else}<p class="hint">This design has no text or pictures to change.</p>{/each}
        <p class="hint">To fill part of a text, type a column's name in it, like “Dear {"{{Name}}"}”.</p>
        {#if lost}<button class="btn" onclick={addPictures}>Add the pictures… ({lost} to find)</button>{/if}
        {#if missing.length}<p class="bad">The list has no column called {missing.join(" or ")}.</p>{/if}
      {/if}
    </section>
    <section>
      {#if preview}
        <img src={preview} alt="Row {shown + 1} filled in" />
        <div class="step"><button class="btn icon" aria-label="Row before" disabled={!shown} onclick={() => shown--}>‹</button><span>{shown + 1} of {table!.rows.length}</span><button class="btn icon" aria-label="Next row" disabled={shown >= table!.rows.length - 1} onclick={() => shown++}>›</button></div>
      {:else}<p class="empty">{table ? "Choose what changes to see it here." : "Each row makes one design: badges, certificates, invitations, price tags."}</p>{/if}
    </section>
  </div>
  <div class="end">
    <label class="field"><span>Kind</span><select aria-label="File kind" bind:value={kind} disabled={done >= 0}><option value="png">PNG pictures</option><option value="jpg">JPG pictures</option><option value="pdf">PDF files</option><option value="print">PDF for a print shop</option></select></label>
    {#if done >= 0}<progress value={done} aria-label="Making the files"></progress><button class="btn" onclick={() => (stop = true)}>Stop</button>
    {:else}<button class="btn main" disabled={!table || !fields.length} onclick={make}>{table && fields.length ? `Make ${table.rows.length} files` : "Make the files"}</button>{/if}
  </div>
</Dialog>

<style>
  .two { display: grid; grid-template-columns: 1fr 1fr; gap: 1.375rem; }
  @media (max-width: 700px) { .two { grid-template-columns: 1fr; } }
  h3 { font-size: 1rem; margin: 0 0 0.5rem; } h3:not(:first-child) { margin-top: 1rem; }
  textarea { width: 100%; font: 0.75rem ui-monospace, monospace; white-space: pre; margin-bottom: 0.375rem; }
  .use { display: grid; grid-template-columns: 1fr 9.375rem; gap: 0.5rem; align-items: center; margin-bottom: 0.3125rem; }
  .use span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .use select { padding: 0.4375rem 0.625rem; border: 0; box-shadow: inset 0 0 0 1px var(--field-line); border-radius: 0.6875rem; background-color: var(--field) !important; background-position: right 0.5rem center !important; }
  .use em { font-style: normal; color: var(--good); }
  img { display: block; max-width: 100%; max-height: 20rem; margin: 0 auto; border-radius: 0.5rem; }
  .step { display: flex; gap: 0.625rem; justify-content: center; align-items: center; margin-top: 0.625rem; }
  .empty { color: var(--muted); background: var(--field); border-radius: 1.125rem; padding: 3.75rem 1.5rem; text-align: center; margin: 0; }
  .bad { color: var(--danger); }
  .end { display: flex; gap: 0.75rem; align-items: center; justify-content: flex-end; margin-top: 1.125rem; }
  progress { flex: 1; }
</style>
