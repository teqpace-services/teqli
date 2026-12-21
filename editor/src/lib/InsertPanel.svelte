<script lang="ts" module>
  import { DEFAULT_COLOURS, type IconOptions } from "./teqons";
  import { FLOWS } from "./flow";
  // Kept outside the panel so switching tabs doesn't lose them.
  const choice = $state<{ look: "" | LookId; search: string; category: string; sets: number; o: IconOptions }>({
    look: "", search: "", category: "", sets: -1, o: { style: "line", weight: "regular", corners: "round", tile: false, ...DEFAULT_COLOURS },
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
  import ElementPic from "./ElementPic.svelte";
  import { inLight, tileOf } from "./element-samples";
  import { KINDS } from "./elements";
  import { KINS, type Kind } from "./element-kit";
  import { panels } from "./panels.svelte";
  import { sheetOf, usual } from "./style";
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
  import { asCommunityLibrary, COMMUNITY } from "./community";
  import { asLibrary, behind, bring, type Library, loadLibraries, saveLibraries, update } from "./library";
  import { boxOf, clone, find, LOOK_NAMES, type LookId, union } from "./model";
  import { parse } from "./editor.svelte";
  import { seen } from "./look";
  import { contrast } from "./looks";
  import { styler } from "./styler.svelte";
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
  $effect.pre(() => { if (choice.sets >= 0 && sets.length > choice.sets) { choice.search = ""; editor.shelf = "yours"; } choice.sets = sets.length; });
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

  // ---- elements ---------------------------------------------------------------------
  const TABS: [typeof editor.shelf, string][] = [["elements", "Elements"], ["loaders", "Loaders"], ["screens", "Screens"], ["icons", "Icons"], ["yours", "Yours"]];
  const LOOKS = LOOK_NAMES;
  // Only the style itself decides how they look, so editing the design doesn't draw them again.
  const wearing = $derived(JSON.stringify(editor.doc.style ? { style: editor.doc.style, tokens: editor.doc.tokens ?? [] } : ((s) => ({ style: s.style, tokens: s.tokens }))(sheetOf(editor.file(), usual.now?.style))));
  const sheet = $derived(inLight(JSON.parse(wearing))), project = $derived(sheet.style.look as LookId), look = $derived(choice.look || project);
  const searching = $derived(choice.search.trim().length > 0), tab = $derived(editor.shelf);
  const fits = (k: Kind) => matching(`${k.name} ${k.about} ${k.group}`);
  const elements = $derived(KINDS.filter((k) => k.group === "Elements" && (!searching || fits(k))));
  const waits = $derived(KINDS.filter((k) => k.group !== "Elements" && (!searching || fits(k))));
  async function put(k: Kind) {
    const own = look !== project, none = !editor.elements.count;
    const id = await editor.insertElement(k);
    if (own) { if (none) styler.whole({ look }); else editor.elementLook(id, look); }
  }
  const menuOf = (e: MouseEvent, k: Kind) => { e.preventDefault(); e.stopPropagation(); editor.menuAt = { x: e.clientX, y: e.clientY, under: [], items: [[{ name: "Add to this screen", icon: "plus", run: () => attempt(() => put(k)) }, { name: "See every state", icon: "eye", run: () => see(k.id) }]] }; };
  const see = (page: string) => { editor.library = { page }; if (panels.phone) editor.drawer = ""; };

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

<PanelHead title="Library">
  {#snippet below()}<label class="field"><Icon name="search" /><input type="search" aria-label="Search the library" placeholder="A button, a loader, a sign-up screen" bind:value={choice.search} oninput={() => (more = SHOWN)} /></label>
  {#if !searching}<div class="tabs" role="tablist" aria-label="What to add">{#each TABS as [id, name]}<button role="tab" aria-selected={tab === id} onclick={() => (editor.shelf = id)}>{name}</button>{/each}</div>{/if}{/snippet}
</PanelHead>

{#snippet tile(k: Kind, live = false)}
  <div class="tile"><button class="add" title="{k.about}{panels.phone ? '' : ' Drag it onto a screen, or press it.'}" aria-label="Add {k.name.toLowerCase()}" draggable="true" ondragstart={(e) => { e.dataTransfer!.setData("text/x-teqli-element", k.id); e.dataTransfer!.effectAllowed = "copy"; }} oncontextmenu={(e) => menuOf(e, k)} onclick={() => attempt(() => put(k))}><span class="show" class:live style:background={sheet.tokens.find((t: { id: string }) => t.id === "paper")?.value ?? "#fff"}>{#if library}<ElementPic kind={k} {sheet} o={{ ...tileOf(k), look }} {live} />{/if}</span><b>{k.name}</b></button>
    <button class="eye" aria-label="{k.name}: every state" title="See every state it has" onclick={() => see(k.id)}><Icon name="eye" /></button></div>
{/snippet}

{#snippet card(doc: typeof editor.doc, n: ReturnType<typeof mains>[0], name: string, note: string, go: () => void)}
  <button class="card" title="Add {name}" onclick={go}><span class="art"><Thumb {doc} node={n} all size={52} /></span><b>{name}</b>{#if note}<small>{note}</small>{/if}</button>
{/snippet}

{#if searching ? elements.length : tab === "elements"}
<section class="section">
  {#if !searching}<div class="looks"><span>Look</span><label class="field"><select aria-label="Look of what you add" value={look} onchange={(e) => { const id = e.currentTarget.value as LookId; choice.look = id === project ? "" : id; }}>{#each LOOKS as [id, name]}<option value={id}>{name}{id === project ? " (this project's)" : ""}</option>{/each}</select></label></div>{/if}
  {#if searching}<div class="grid">{#each elements as k (k.id)}{@render tile(k)}{/each}</div>
  {:else}{#each KINS as kin}{@const list = elements.filter((k) => (k.kin ?? "Content") === kin)}
    {#if list.length}<h4 class="kin">{kin}</h4><div class="grid">{#each list as k (k.id)}{@render tile(k)}{/each}</div>{/if}
  {/each}{/if}
  {#if !searching}<p class="hint foot">{panels.phone ? "Press one to add it." : "Drag one onto a screen, or press it."} Colours and letters come from your style.</p>
  <div class="two"><button class="btn" onclick={() => see("words")}>Try real words</button></div>{/if}
</section>
{/if}
{#if searching ? waits.length : tab === "loaders"}
  {#each [["Simple", "Simple"], ["With a feeling", "With a feeling"], ["Answers", "Answers"]] as [group, title]}{@const list = waits.filter((k) => k.group === group)}
    {#if list.length}<Section {title} id="lib-{group}"><div class="grid">{#each list as k (k.id)}{@render tile(k, k.group !== "Answers" && !searching)}{/each}</div></Section>{/if}
  {/each}
  {#if !searching}<section class="section"><div class="two"><button class="btn" onclick={() => see("loaders")}>Play a whole wait</button><button class="btn" onclick={() => see("moves")}>Coming and going</button></div></section>{/if}
{/if}
{#if searching ? FLOWS.some((f) => matching(`${f.name} ${f.about} screens flow`)) : tab === "screens"}
<section class="section flows">
  {#each FLOWS.filter((f) => !searching || matching(`${f.name} ${f.about} screens flow`)) as f (f.id)}<button class="flow" onclick={() => see(f.id)}><span><Icon name={f.icon} /></span><b>{f.name}</b><small>{f.names.length === 1 ? "A whole page that works" : `${f.names.length} screens that work`}, in your style</small></button>{/each}
  {#if !searching}<p class="hint foot">Whole screens for apps, websites and print are in Templates.</p><button class="btn" onclick={() => (editor.drawer = "templates")}>Open Templates</button>{/if}
</section>
{/if}
{#if !searching && tab === "loaders"}
<Section title="Characters" id="living">
  <div class="living">{#each LIVING as [id, name, file]}<button title="Add {name.toLowerCase()}" onclick={() => editor.addDoc(JSON.parse(file), name, false)}><img alt="" use:thumb={{ key: id, make: async () => bare(file) }} /><small>{name}</small></button>{/each}</div>
</Section>
{/if}

{#if searching ? found.length : tab === "icons"}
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
      {#if found.length > more}<button class="btn" onclick={() => (more += 240)}>Show more of {found.length}</button>{/if}
  {:else}<p class="hint">Loading icons…</p>{/if}
</Section>
{/if}

{#if (searching && shownSets.length) || (!searching && tab === "yours")}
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

{#if !searching && tab === "yours"}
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
<Section title="From the community" folded>
  {#each COMMUNITY as p (p.id)}{@const added = shelf.some((l) => l.id === `community_${p.id}`)}
    <div class="piece"><b>{p.about.name}</b><span class="hint">{p.about.about}</span><span class="hint">By {#if p.about.link}<a href={p.about.link} target="_blank" rel="noreferrer">{p.about.maker}</a>{:else}{p.about.maker}{/if}, {p.about.licence}</span>
      <button class="btn" disabled={added} onclick={() => attempt(async () => { await keep(asCommunityLibrary(p)); opened = `community_${p.id}`; editor.say(`Added "${p.about.name}" to your libraries.`); })}>{added ? "In your libraries" : "Add to my libraries"}</button></div>
  {/each}
  <p class="hint">Made by anyone, checked like Teqli's own, and looked at by a person before they are listed. <a href="https://github.com/teqpace-services/teqli/tree/main/community" target="_blank" rel="noreferrer">Offer one</a>.</p>
</Section>
{/if}

<section class="section two"><button class="btn" onclick={() => attempt(async () => editor.addFiles(await pickFiles("image/png,image/jpeg,image/webp,image/gif,image/svg+xml,.svg", true)))}><Icon name="image" />Add a picture</button></section>
{#if searching && library && !elements.length && !waits.length && !shownSets.length && !found.length}<section class="section"><p class="hint">Nothing is called that. Try a simpler word.</p></section>{/if}

<style>
  .tabs { display: flex; gap: 0.3125rem; margin: 0.625rem 0.25rem 2px 0; flex-wrap: wrap; } .tabs button { border: 0; background: var(--soft); color: var(--text); border-radius: 62.4375rem; padding: 0 0.6875rem; min-height: 1.875rem; font-size: 0.8125rem; font-weight: 600; } .tabs button:hover { background: var(--softer); } .tabs [aria-selected="true"] { background: var(--on) !important; color: var(--on-ink); }
  .looks { display: flex; align-items: center; gap: 0.625rem; margin-bottom: 0.75rem; font-size: 0.8125rem; color: var(--muted); } .looks .field { flex: 1; }
  .grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0.625rem 0.5rem; } .kin { margin: 0.875rem 0 0.5rem; font-size: 0.75rem; font-weight: 600; color: var(--muted); } .kin:first-of-type { margin-top: 0.25rem; } .tile { position: relative; min-width: 0; } .add { width: 100%; border: 0; background: none; padding: 0; display: grid; gap: 0.3125rem; text-align: center; font-size: 0.7812rem; } .add b { font-weight: 600; font-size: 0.75rem; margin: 0 -0.25rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .show { display: grid; height: 4.125rem; padding: 0.3125rem; border-radius: 0.8125rem; overflow: hidden; transition: transform 0.2s cubic-bezier(0.2, 2, 0.4, 1), box-shadow 0.15s; pointer-events: none; } .show.live { height: 5.25rem; } .add:hover .show, .add:focus-visible .show { transform: translateY(-2px); box-shadow: 0 0 0 2px var(--accent); }
  .eye { position: absolute; top: 0.25rem; right: 0.25rem; width: 1.625rem; height: 1.625rem; border: 0; border-radius: 0.5625rem; background: var(--dialog); color: var(--bright); display: grid; place-items: center; padding: 0; opacity: 0; } .tile:hover .eye, .eye:focus-visible { opacity: 1; } .eye :global(svg) { width: 1rem; height: 1rem; }
  .foot { margin: 0.875rem 0 0.625rem; } .two { display: grid; gap: 0.5rem; } .two .btn { min-height: 2.375rem; } .two .btn { display: flex; align-items: center; justify-content: center; gap: 0.4375rem; padding: 0 0.5rem; } .two .btn :global(svg) { width: 1.0625rem; height: 1.0625rem; }
  .flows { display: grid; gap: 0.5rem; } .flow { width: 100%; border: 0; border-radius: 1.125rem; background: var(--soft); padding: 1rem; display: grid; text-align: left; gap: 0.1875rem; } .flow:hover { background: var(--softer); } .flow span :global(svg) { width: 1.875rem; height: 1.875rem; color: var(--accent); } .flow small { color: var(--muted); font-size: 0.8125rem; }
  @media (max-width: 860px) { .eye { opacity: 1; width: 2.25rem; height: 2.25rem; } .tabs button { min-height: 2.5rem; padding: 0 0.875rem; } .show { height: 5.25rem; } .two .btn { min-height: 2.875rem; } }
  .living { display: grid; grid-template-columns: repeat(auto-fill, minmax(4rem, 1fr)); gap: 0.5rem; }
  .living button { border: 0; background: none; padding: 0; display: grid; gap: 0.1875rem; justify-items: center; min-width: 0; }
  .living img { width: 100%; height: 3.875rem; object-fit: contain; padding: 0.375rem; border-radius: 0.875rem; background: var(--soft); transition: transform 0.2s cubic-bezier(0.2, 2, 0.4, 1); }
  .living button:hover img { background: var(--softer); transform: translateY(-2px) scale(1.03, 0.97); }
  .living small { font-size: 0.75rem; color: var(--muted); white-space: nowrap; }
  .tray { display: grid; gap: 0.5rem; margin-top: 0.5rem; padding: 0.625rem; border-radius: 0.9375rem; background: var(--soft); }
  .cards { display: grid; grid-template-columns: 1fr 1fr; gap: 0.5rem; }
  .card { border: 0; background: none; padding: 0; display: grid; text-align: left; min-width: 0; font-size: 0.8125rem; }
  .card b { font-weight: 600; margin-top: 0.3125rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .card small { color: var(--muted); font-size: 0.75rem; }
  .art { display: grid; align-items: center; height: 4.75rem; padding: 0.75rem; border-radius: 0.875rem; background: var(--tray); transition: transform 0.2s cubic-bezier(0.2, 2, 0.4, 1); }
  .card:hover .art { box-shadow: 0 0 0 2px var(--accent); transform: translateY(-2px); }
  .keep { margin-top: 0.625rem; }
  .lib { margin-bottom: 0.5rem; }
  .piece { display: flex; flex-direction: column; gap: 2px; padding: 0.5rem 0; border-bottom: 1px solid var(--line); } .piece .btn { margin-top: 0.375rem; } .piece a { color: inherit; }
  .lib summary { cursor: pointer; padding: 0.375rem 0; display: flex; justify-content: space-between; font-weight: 600; }
  .lib .btn { width: 100%; margin: 0.375rem 0 0.25rem; }
  .lib .new { background: var(--accent); color: var(--accent-ink); }
  .lib .quiet { color: var(--muted); }
  .icons { display: grid; grid-template-columns: repeat(auto-fill, minmax(2.5rem, 1fr)); gap: 0.3125rem; margin: 0.625rem 0; }
  .icons button { aspect-ratio: 1; border: 0; border-radius: 0.6875rem; background: var(--tile); display: grid; place-items: center; padding: 0; }
  .icons button:hover { box-shadow: 0 0 0 2px var(--accent); }
  .icons :global(svg) { display: block; }
</style>
