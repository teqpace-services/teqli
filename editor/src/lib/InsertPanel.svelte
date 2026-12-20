<script lang="ts" module>
  import { DEFAULT_COLOURS, type IconOptions } from "./teqons";
  // Kept outside the panel so switching tabs doesn't lose them.
  const choice = $state<{ search: string; category: string; sets: number; o: IconOptions }>({
    search: "", category: "", sets: 0, o: { style: "line", weight: "regular", corners: "round", tile: false, ...DEFAULT_COLOURS },
  });
</script>

<script lang="ts">
  import bellFile from "../../../examples/notification-bell.teq.json?raw";
  import blobFile from "../../../examples/curious-blob.teq.json?raw";
  import buttonFile from "../../../examples/like-button.teq.json?raw";
  import catFile from "../../../examples/cat.teq.json?raw";
  import dotsFile from "../../../examples/loading-dots.teq.json?raw";
  import mascotFile from "../../../examples/mascot.teq.json?raw";
  import type { Doc } from "./model";
  import PanelHead from "./PanelHead.svelte";
  import { pins } from "./pins.svelte";
  import { thumb } from "./thumb";
  import Section from "./Section.svelte";
  import Icon from "./Icon.svelte";
  import Thumb from "./Thumb.svelte";
  import { onMount } from "svelte";
  import ColorField from "./ColorField.svelte";
  import { components, variantsOf } from "./compose";
  import { editor } from "./editor.svelte";
  import { history } from "./history.svelte";
  import { pickFiles } from "./files";
  import { asLibrary, behind, bring, type Library, loadLibraries, saveLibraries, update } from "./library";
  import { boxOf, clone, find, union } from "./model";
  import { parse } from "./editor.svelte";
  import { seen } from "./look";
  import { contrast } from "./looks";
  import { loadTeqons, STYLES } from "./teqons";

  const SHOWN = 120;
  let library = $state.raw<Awaited<ReturnType<typeof loadTeqons>> | null>(null);
  let more = $state(SHOWN), styling = $state(false);
  const o = choice.o;
  // On a tile of its own an icon already has the background it needs.
  const shown = $derived(o.tile ? o : { fill: seen(o.fill), stroke: seen(o.stroke) });
  // Solid icons have white details, which need a dark colour once the shape itself is nearly white.
  const inside = (svg: string) => (o.style === "solid" && shown.fill !== o.fill && contrast(shown.fill, "#ffffff") < 3 ? svg.replace(/<defs>.*?<\/defs>|#fff\b/gs, (m) => (m === "#fff" ? "var(--tile)" : m)) : svg);

  onMount(() => { loadTeqons().then((l) => (library = l), () => editor.say("The icons couldn't be loaded. Check your connection.")); });

  const found = $derived.by(() => {
    if (!library) return [];
    const words = choice.search.toLowerCase().split(/[\s-]+/).filter(Boolean);
    const list = choice.category ? library.categories[choice.category].filter((n) => library!.icons[n]) : library.names;
    const match = list.filter((n) => words.every((w) => n.includes(w)));
    // Names that start with what was typed come first.
    return words.length ? match.sort((a, b) => +b.startsWith(words[0]) - +a.startsWith(words[0]) || a.length - b.length) : pins.first(match, (n) => `icon-${n}`);
  });
  const sets = $derived(components(editor.doc).filter((n, i, all) => all.findIndex((m) => m.component!.set === n.component!.set) === i));
  const matching = (name: string) => choice.search.toLowerCase().split(/\s+/).every((w) => name.toLowerCase().includes(w));
  // A component just made is shown, not left out by an old search.
  $effect.pre(() => { if (sets.length > choice.sets) choice.search = ""; choice.sets = sets.length; });
  const LIVING: [string, string, string][] = [["mascot", "Mascot", mascotFile], ["cat", "Cat", catFile], ["blob", "Curious blob", blobFile], ["button", "Like button", buttonFile], ["bell", "Bell", bellFile], ["dots", "Loading dots", dotsFile]];
  const bare = (json: string) => { const d = JSON.parse(json) as Doc, b = union(d.nodes!.map(boxOf))!; // only the thing itself
    for (const n of d.nodes!) { n.look.x += 6 - b.x; n.look.y += 6 - b.y; }
    d.board = { ...d.board, width: b.width + 12, height: b.height + 12, background: undefined };
    return d; };
  function iconMenu(e: MouseEvent, name: string) {
    e.preventDefault(); e.stopPropagation();
    editor.menuAt = { x: e.clientX, y: e.clientY, under: [], items: [
      [{ name: "Add to this design", icon: "plus", run: () => attempt(() => editor.addIcon(name, $state.snapshot(o))) }, ...(picked ? [{ name: "Swap the picked icon for it", icon: "swap" as const, run: () => attempt(() => editor.changeIcon(picked!.id, { name })) }] : [])],
      [{ name: pins.has(`icon-${name}`) ? "Don't keep at the top" : "Keep at the top", icon: "up", run: () => pins.turn(`icon-${name}`) }, { name: "Copy its name", icon: "copy", run: () => navigator.clipboard?.writeText(name).catch(() => editor.say("This browser wouldn't copy it.")) }],
    ] };
  }
  const shownSets = $derived(sets.filter((n) => matching(n.component!.set)));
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

<PanelHead title="Insert">
  {#snippet below()}<div class="top"><button class="btn" onclick={() => attempt(async () => editor.addFiles(await pickFiles("image/png,image/jpeg,image/webp,image/gif,image/svg+xml,.svg", true)))}><Icon name="image" />Add a picture</button></div>
  <label class="field"><Icon name="search" /><input type="search" aria-label="Search icons" placeholder="Search {library?.names.length ?? 986} icons{sets.length ? ' and components' : ''}" bind:value={choice.search} oninput={() => (more = SHOWN)} /></label>{/snippet}
</PanelHead>

{#snippet card(doc: typeof editor.doc, n: ReturnType<typeof mains>[0], name: string, note: string, go: () => void)}
  <button class="card" title="Add {name}" onclick={go}><span class="art"><Thumb {doc} node={n} all size={52} /></span><b>{name}</b>{#if note}<small>{note}</small>{/if}</button>
{/snippet}

{#if (!editor.simple && !choice.search) || shownSets.length}
<Section title="Your components" id="components">
  <div class="cards">
    {#each shownSets as main (main.id)}
      {@const many = variantsOf(editor.doc, main).length}
      {@render card(editor.doc, main, main.component!.set, many > 1 ? `${many} variants` : "", () => editor.place(main))}
    {/each}
  </div>
  {#if !sets.length}<p class="hint">Draw something once and use it everywhere: select it and choose “Make component”. Copies follow the original.</p>{/if}
  {#if sets.some((n) => !n.from)}<button class="btn keep" onclick={() => attempt(publish)}>{shelf.some((l) => l.id === editor.doc.library) ? "Update the library from this design" : "Use these in other designs"}</button>{/if}
</Section>
{/if}

{#if !choice.search}
<Section title="Alive already" id="living">
  <div class="living">{#each LIVING as [id, name, file]}<button title="Add {name.toLowerCase()}" onclick={() => editor.addDoc(JSON.parse(file), name, false)}><img alt="" use:thumb={{ key: id, make: async () => bare(file) }} /><small>{name}</small></button>{/each}</div>
</Section>
{/if}

<Section title="Icons">
  {#snippet actions()}<button class="tiny" class:on={styling} aria-expanded={styling} aria-label="How icons look" title="How icons look: style, weight and colours" onclick={() => (styling = !styling)}><Icon name="follow" /></button>{/snippet}
  <label class="field"><select aria-label="Icon category" bind:value={choice.category} onchange={() => (more = SHOWN)}>
    <option value="">All kinds</option>
    {#each Object.keys(library?.categories ?? {}) as c}<option value={c}>{c}</option>{/each}
  </select></label>
  {#if styling}
    <div class="tray">
      <div class="seg" role="group" aria-label="Icon weight">{#each [["thin", "Thin"], ["regular", "Regular"], ["bold", "Bold"]] as const as [v, name]}<button aria-pressed={o.weight === v} onclick={() => (o.weight = v)}>{name}</button>{/each}</div>
      <div class="grid2">
        <label class="field"><select aria-label="Icon style" bind:value={o.style}>{#each STYLES as [id, name]}<option value={id}>{name}</option>{/each}</select></label>
        <label class="field"><select aria-label="Icon corners" bind:value={o.corners}><option value="round">Round</option><option value="sharp">Sharp</option></select></label>
      </div>
      <ColorField label="Main" value={o.fill} set={(v) => (o.fill = v!)} />
      <ColorField label="Accent" value={o.stroke} set={(v) => (o.stroke = v!)} />
      <label class="row"><input type="checkbox" bind:checked={o.tile} /> On a tile</label>
    </div>
  {/if}
  {#if picked}<p class="hint">Clicking an icon swaps the selected one.</p>{/if}
  {#if library}
    <div class="icons">
      {#each found.slice(0, more) as name (name)}
        <button title={name} aria-label={name} oncontextmenu={(e) => iconMenu(e, name)} onclick={() => attempt(() => (picked ? editor.changeIcon(picked.id, { name }) : editor.addIcon(name, $state.snapshot(o))))}>
          {@html inside(library.renderTeqon(library.icons[name], { style: o.style, weight: o.weight, corners: o.corners, tile: o.tile, primary: shown.fill, secondary: shown.stroke, size: 26 }))}
        </button>
      {/each}
    </div>
    {#if !found.length}<p class="hint">No icon is called that. Try a simpler word.</p>{/if}
    {#if found.length > more}<button class="btn" onclick={() => (more += 240)}>Show more of {found.length}</button>{/if}
  {:else}<p class="hint">Loading icons…</p>{/if}
</Section>

{#if (!editor.simple || shelf.length) && !choice.search}
<Section title="Libraries" folded={!shelf.length}>
  {#snippet actions()}<button class="tiny" aria-label="Add a library from a .teq file" title="Add a library from a .teq file" onclick={() => attempt(fromFile)}><Icon name="plus" /></button>{/snippet}
  {#each shelf as lib (lib.id)}
    {@const old = editor.doc.library === lib.id ? [] : behind(editor.doc, lib)}
    <details class="lib" open={opened === lib.id || old.length > 0} ontoggle={(e) => { if (e.currentTarget.open) opened = lib.id; else if (opened === lib.id) opened = ""; }}>
      <summary>{lib.name}<span class="hint">{mains(lib).length}</span></summary>
      {#if old.length}<button class="btn new" onclick={() => { history.keep(`Before updating ${lib.name}`); editor.change((d) => update(d, lib)); editor.say("Brought up to date. Undo goes back."); }}>Bring {old.length === 1 ? "1 component" : `${old.length} components`} up to date</button>{/if}
      {#if editor.doc.library === lib.id}<p class="hint">This design is where it's made.</p>{:else}
        <div class="cards">{#each mains(lib) as n (n.id)}{@render card(lib.doc, n, label(lib, n), "", () => use(lib, n.id))}{/each}</div>
      {/if}
      <button class="btn quiet" onclick={() => attempt(async () => { const list = shelf.filter((l) => l !== lib); await saveLibraries(list); shelf = list; })}>Remove library</button>
    </details>
  {/each}
  <p class="hint">Components you keep to use in any design. To share one, send your team the .teq file it's made in.</p>
</Section>
{/if}

<style>
  .top { margin: 8px 4px 0 0; }
  .top .btn { display: flex; align-items: center; justify-content: center; gap: 8px; width: 100%; min-height: 38px; }
  .top .btn :global(svg) { width: 18px; height: 18px; }
  .living { display: grid; grid-template-columns: repeat(auto-fill, minmax(64px, 1fr)); gap: 8px; }
  .living button { border: 0; background: none; padding: 0; display: grid; gap: 3px; justify-items: center; min-width: 0; }
  .living img { width: 100%; height: 62px; object-fit: contain; padding: 6px; border-radius: 14px; background: var(--soft); transition: transform 0.2s cubic-bezier(0.2, 2, 0.4, 1); }
  .living button:hover img { background: var(--softer); transform: translateY(-2px) scale(1.03, 0.97); }
  .living small { font-size: 12px; color: var(--muted); white-space: nowrap; }
  .tray { display: grid; gap: 8px; margin-top: 8px; padding: 10px; border-radius: 15px; background: var(--soft); }
  .cards { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  .card { border: 0; background: none; padding: 0; display: grid; text-align: left; min-width: 0; font-size: 13px; }
  .card b { font-weight: 600; margin-top: 5px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .card small { color: var(--muted); font-size: 12px; }
  .art { display: grid; align-items: center; height: 76px; padding: 12px; border-radius: 14px; background: var(--tray); transition: transform 0.2s cubic-bezier(0.2, 2, 0.4, 1); }
  .card:hover .art { box-shadow: 0 0 0 2px var(--accent); transform: translateY(-2px); }
  .keep { margin-top: 10px; }
  .lib { margin-bottom: 8px; }
  .lib summary { cursor: pointer; padding: 6px 0; display: flex; justify-content: space-between; font-weight: 600; }
  .lib .btn { width: 100%; margin: 6px 0 4px; }
  .lib .new { background: var(--accent); color: var(--accent-ink); }
  .lib .quiet { color: var(--muted); }
  .icons { display: grid; grid-template-columns: repeat(auto-fill, minmax(40px, 1fr)); gap: 5px; margin: 10px 0; }
  .icons button { aspect-ratio: 1; border: 0; border-radius: 11px; background: var(--tile); display: grid; place-items: center; padding: 0; }
  .icons button:hover { box-shadow: 0 0 0 2px var(--accent); }
  .icons :global(svg) { display: block; }
</style>
