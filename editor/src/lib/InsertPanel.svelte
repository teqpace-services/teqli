<script lang="ts" module>
  import { DEFAULT_COLOURS, type IconOptions } from "./teqons";
  // Kept outside the panel so switching tabs doesn't lose them.
  const choice = $state<{ search: string; category: string; o: IconOptions }>({
    search: "", category: "", o: { style: "line", weight: "regular", corners: "round", tile: false, ...DEFAULT_COLOURS },
  });
</script>

<script lang="ts">
  import { onMount } from "svelte";
  import ColorField from "./ColorField.svelte";
  import { components, variantsOf } from "./compose";
  import { editor } from "./editor.svelte";
  import { pickFiles } from "./files";
  import { asLibrary, behind, bring, type Library, loadLibraries, saveLibraries, update } from "./library";
  import { clone, find } from "./model";
  import { parse } from "./editor.svelte";
  import { loadTeqons, STYLES } from "./teqons";

  const SHOWN = 120;
  let library = $state.raw<Awaited<ReturnType<typeof loadTeqons>> | null>(null);
  let more = $state(SHOWN);
  const o = choice.o;

  onMount(() => { loadTeqons().then((l) => (library = l), () => editor.say("The icons couldn't be loaded. Check your connection.")); });

  const found = $derived.by(() => {
    if (!library) return [];
    const words = choice.search.toLowerCase().split(/[\s-]+/).filter(Boolean);
    const list = choice.category ? library.categories[choice.category].filter((n) => library!.icons[n]) : library.names;
    const match = list.filter((n) => words.every((w) => n.includes(w)));
    // Names that start with what was typed come first.
    return words.length ? match.sort((a, b) => +b.startsWith(words[0]) - +a.startsWith(words[0]) || a.length - b.length) : match;
  });
  const sets = $derived(components(editor.doc).filter((n, i, all) => all.findIndex((m) => m.component!.set === n.component!.set) === i));
  const picked = $derived(editor.one?.look.icon ? editor.one : null);

  let opened = $state("");
  let shelf = $state.raw<Library[]>([]);
  onMount(() => { loadLibraries().then((l) => (shelf = l)); });
  async function keep(lib: Library) {
    const list = [...shelf.filter((l) => l.id !== lib.id), clone(lib)];
    await saveLibraries(list);
    shelf = list;
  }
  async function publish() {
    const lib = asLibrary($state.snapshot(editor.doc) as typeof editor.doc);
    await keep(lib);
    if (!editor.doc.library) editor.change((d) => { d.library = lib.id; });
    editor.say(`Saved "${lib.name}". Its components are now in the Insert tab of every design on this computer.`);
  }
  async function fromFile() {
    const [f] = await pickFiles(".json,.teq,application/json");
    if (!f) return;
    const doc = await parse(await f.text());
    // The same file gives the same library, also on a computer where it has never been opened.
    doc.library ??= `lib_${(doc.name ?? f.name).toLowerCase().replace(/[^a-z0-9]+/g, "_")}`;
    await keep(asLibrary(doc));
  }
  function use(lib: Library, id: string) {
    const here = find(editor.doc, `${lib.id}-${id}`);
    if (here?.component) return editor.place(here);
    const c = editor.centre();
    let made = "";
    editor.change((d) => { made = bring(d, lib, id, c.x, c.y); });
    editor.select([made]);
  }
  const mains = (lib: Library) => components(lib.doc);
  const label = (lib: Library, n: ReturnType<typeof mains>[0]) => (variantsOf(lib.doc, n).length > 1 ? `${n.component!.set}, ${n.component!.variant}` : n.component!.set);

  async function attempt(job: () => Promise<unknown>) {
    try { await job(); } catch (e) { editor.say(e instanceof Error ? e.message : String(e)); }
  }
</script>

<section class="section">
  <h2>Pictures</h2>
  <button class="btn" onclick={() => attempt(async () => editor.addFiles(await pickFiles("image/png,image/jpeg,image/webp,image/gif,image/svg+xml,.svg", true)))}>Add image or SVG…</button>
  <p class="hint">Or drop files on the canvas. SVGs come in as shapes you can edit.</p>
</section>

<section class="section">
  <h2>Components</h2>
  {#each sets as main (main.id)}
    <div class="row">
      <button class="btn wide" onclick={() => editor.place(main)}>{main.component!.set}</button>
      {#if variantsOf(editor.doc, main).length > 1}<span class="hint">{variantsOf(editor.doc, main).length} variants</span>{/if}
    </div>
  {:else}
    <p class="hint">Select a layer and choose "Make component" in the Design tab. Copies you place from here follow it.</p>
  {/each}
  {#if sets.some((n) => !n.from)}<button class="btn keep" onclick={() => attempt(publish)}>{shelf.some((l) => l.id === editor.doc.library) ? "Update the library from this design" : "Use these in other designs"}</button>{/if}
</section>

<section class="section">
  <h2>Libraries</h2>
  {#each shelf as lib (lib.id)}
    {@const old = editor.doc.library === lib.id ? [] : behind(editor.doc, lib)}
    <details class="lib" open={opened === lib.id || old.length > 0} ontoggle={(e) => { if (e.currentTarget.open) opened = lib.id; else if (opened === lib.id) opened = ""; }}>
      <summary>{lib.name}<span class="hint">{mains(lib).length}</span></summary>
      {#if old.length}<button class="btn new" onclick={() => { editor.change((d) => update(d, lib)); editor.say("Brought up to date. Undo goes back."); }}>Bring {old.length === 1 ? "1 component" : `${old.length} components`} up to date</button>{/if}
      {#if editor.doc.library === lib.id}<p class="hint">This design is where it's made.</p>{:else}
        {#each mains(lib) as n (n.id)}<button class="btn wide" onclick={() => use(lib, n.id)}>{label(lib, n)}</button>{/each}
      {/if}
      <button class="btn quiet" onclick={() => attempt(async () => { const list = shelf.filter((l) => l !== lib); await saveLibraries(list); shelf = list; })}>Remove library</button>
    </details>
  {:else}<p class="hint">Components you keep to use in any design.</p>{/each}
  <button class="btn" onclick={() => attempt(fromFile)}>Add from a .teq file…</button>
  <p class="hint">To share one with your team, send them the .teq file it's made in.</p>
</section>

<section class="section">
  <h2>Teqons icons</h2>
  <label class="field"><input type="search" aria-label="Search icons" placeholder="Search {library?.names.length ?? 982} icons" bind:value={choice.search} oninput={() => (more = SHOWN)} /></label>
  <div class="grid2 gap">
    <label class="field"><select aria-label="Icon category" bind:value={choice.category} onchange={() => (more = SHOWN)}>
      <option value="">All categories</option>
      {#each Object.keys(library?.categories ?? {}) as c}<option value={c}>{c}</option>{/each}
    </select></label>
    <label class="field"><select aria-label="Icon style" bind:value={o.style}>{#each STYLES as [id, name]}<option value={id}>{name}</option>{/each}</select></label>
    <label class="field"><select aria-label="Icon weight" bind:value={o.weight}><option value="thin">Thin</option><option value="regular">Regular</option><option value="bold">Bold</option></select></label>
    <label class="field"><select aria-label="Icon corners" bind:value={o.corners}><option value="round">Round ends</option><option value="sharp">Sharp ends</option></select></label>
  </div>
  <label class="row gap"><input type="checkbox" bind:checked={o.tile} /> On a tile</label>
  <ColorField label="Main" value={o.fill} set={(v) => (o.fill = v!)} />
  <ColorField label="Accent" value={o.stroke} set={(v) => (o.stroke = v!)} />
  {#if picked}<p class="hint">Clicking an icon swaps the selected one.</p>{/if}
  {#if library}
    <div class="icons">
      {#each found.slice(0, more) as name (name)}
        <button title={name} aria-label={name} onclick={() => attempt(() => (picked ? editor.changeIcon(picked.id, { name }) : editor.addIcon(name, $state.snapshot(o))))}>
          {@html library.renderTeqon(library.icons[name], { style: o.style, weight: o.weight, corners: o.corners, tile: o.tile, primary: o.fill, secondary: o.stroke, size: 26 })}
        </button>
      {/each}
    </div>
    {#if !found.length}<p class="hint">No icon is called that. Try a simpler word.</p>{/if}
    {#if found.length > more}<button class="btn" onclick={() => (more += 240)}>Show more of {found.length}</button>{/if}
  {:else}<p class="hint">Loading icons…</p>{/if}
</section>

<style>
  .gap { margin-top: 8px; }
  .keep { margin-top: 8px; }
  .lib { margin-bottom: 8px; }
  .lib summary { cursor: pointer; padding: 6px 0; display: flex; justify-content: space-between; font-weight: 600; }
  .lib .btn { width: 100%; margin-bottom: 4px; }
  .lib .new { background: var(--red); border-color: var(--red); color: #fff; }
  .lib .quiet { color: var(--muted); }
  .wide { flex: 1; text-align: left; overflow: hidden; text-overflow: ellipsis; }
  .icons { display: grid; grid-template-columns: repeat(6, 1fr); gap: 4px; margin: 10px 0; }
  .icons button { aspect-ratio: 1; border: 0; border-radius: 6px; background: none; display: grid; place-items: center; padding: 0; }
  .icons button:hover { background: var(--field); }
  .icons :global(svg) { display: block; }
</style>
