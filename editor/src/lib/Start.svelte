<script lang="ts">
  import { onMount } from "svelte";
  import { type Brand, loadBrand } from "./brand";
  import { editor } from "./editor.svelte";
  import Icon, { type IconName } from "./Icon.svelte";
  import Mascot from "./Mascot.svelte";
  import { blankDoc, type Doc } from "./model";
  import { pins } from "./pins.svelte";
  import { recent } from "./recent";
  import TemplateCard from "./TemplateCard.svelte";
  import { KINDS, matching } from "./template-kinds";
  import { thumb } from "./thumb";

  /** The first screen: carry on, start blank, or start from something. `id` is the design carried on with. */
  const { use }: { use: (doc: Doc, id?: string) => void } = $props();
  let search = $state(""), kind = $state("All"), branded = $state(false), brand = $state.raw<Brand | null>(null), own = $state(false), more = $state(40);
  let w = $state(800), h = $state(600), list = $state.raw(recent.list());
  let field: HTMLInputElement;
  onMount(() => { if (matchMedia("(hover: hover)").matches) field.focus(); loadBrand().then((b) => (brand = b)); });

  const STARTS: [string, string, IconName, number, number, string, number?][] = [
    ["Button", "240 × 80", "button", 240, 80, "component"], ["Phone screen", "390 × 844", "phone", 390, 844, "app"], ["Square post", "1080 × 1080", "post", 1080, 1080, "animated"],
    ["Poster", "A3", "poster", 1754, 2480, "print", 297], ["Business card", "85 × 55 mm", "card", 1004, 650, "print", 85],
  ];
  function blank(name = "Untitled", width = 800, height = 560, type = "animated", mm?: number) {
    const doc = blankDoc(width, height, type);
    doc.name = name;
    if (mm) doc.board.print = { width: mm };
    use(doc);
  }
  const words = $derived(search.trim().toLowerCase());
  const carry = $derived(list.filter((r) => r.name.toLowerCase().includes(words)).slice(0, words ? 12 : 8));
  const found = $derived(pins.first(matching(kind, search), (t) => t.id));
  function when(at: number) {
    const m = Math.round((Date.now() - at) / 60_000), days = Math.floor((new Date().setHours(0, 0, 0, 0) - new Date(at).setHours(0, 0, 0, 0)) / 86_400_000);
    if (m < 1) return "Changed just now";
    if (m < 60) return `Changed ${m} ${m === 1 ? "minute" : "minutes"} ago`;
    if (!days) return `Changed ${Math.round(m / 60)} ${Math.round(m / 60) === 1 ? "hour" : "hours"} ago`;
    if (days === 1) return "Changed yesterday";
    return days < 7 ? `Changed on ${new Date(at).toLocaleDateString("en", { weekday: "long" })}` : `Changed ${new Date(at).toLocaleDateString("en", { day: "numeric", month: "long" })}`;
  }
  async function go(id: string) {
    const doc = await recent.open(id);
    if (doc) use(doc, id); else { recent.forget(id); list = recent.list(); editor.say("That design is no longer kept on this device."); }
  }
  function menu(e: MouseEvent, r: (typeof list)[0]) {
    e.preventDefault(); e.stopPropagation();
    editor.menuAt = { x: e.clientX, y: e.clientY, under: [], items: [[{ name: "Carry on with it", icon: "open", run: () => go(r.id) }, { name: "Open a copy", icon: "copy", run: async () => { const doc = await recent.open(r.id); if (doc) { doc.name = `${r.name}, copy`; use(doc); } } }], [{ name: "Take it off this list", icon: "trash", run: () => { recent.forget(r.id); list = recent.list(); } }]] };
  }
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div class="start" role="dialog" aria-label="Start" tabindex="-1">
  <div class="in">
    <header><Mascot /><h1>What are we bringing to life?</h1><button class="btn close" onclick={() => (editor.choosing = false)}>{editor.doc.nodes?.length ? "Back to the design" : "Close"}</button></header>
    <div class="ask"><Icon name="search" /><input type="search" bind:this={field} aria-label="Search templates" placeholder="A wedding invitation, a birthday poster, a badge…" bind:value={search} oninput={() => (more = 40)} /><button class="btn" onclick={() => blank()}><Icon name="plus" />Blank board</button></div>
    {#if !words}
      <div class="sizes">
        {#each STARTS as [name, about, icon, width, height, type, mm]}<button onclick={() => blank(name, width, height, type, mm)}><Icon name={icon} two /><span><b>{name}</b><small>{about}</small></span></button>{/each}
        {#if own}<form onsubmit={(e) => { e.preventDefault(); blank("Untitled", Math.round(Math.min(8000, Math.max(1, w))), Math.round(Math.min(8000, Math.max(1, h)))); }}>
          <input type="number" aria-label="Width of the board" min="1" max="8000" bind:value={w} /><span>×</span><input type="number" aria-label="Height of the board" min="1" max="8000" bind:value={h} /><button class="btn go">Go</button></form>
        {:else}<button onclick={() => (own = true)}><Icon name="ruler" two /><span><b>My own size</b></span></button>{/if}
      </div>
    {/if}
    {#if carry.length}
      <h2>Carry on</h2>
      <div class="grid">
        {#each carry as r (r.id)}<button class="card" onclick={() => go(r.id)} oncontextmenu={(e) => menu(e, r)}><span class="frame"><img alt="" use:thumb={{ key: `${r.id}${r.at}`, make: () => recent.open(r.id) }} /></span><b>{r.name}{#if r.alive}<i title="Alive"></i>{/if}</b><small>{when(r.at)}</small></button>{/each}
      </div>
    {/if}
    <div class="line"><h2>Start from something</h2>
      <label class="row"><input type="checkbox" bind:checked={branded} /> In my colours</label>
      <div class="chips" role="group" aria-label="Kind">{#each KINDS as k}<button class="btn" class:on={kind === k} aria-pressed={kind === k} onclick={() => (kind = k)}>{k}</button>{/each}</div></div>
    <div class="grid">{#each found.slice(0, more) as t (t.id)}<TemplateCard {t} {use} brand={branded ? brand : null} />{:else}<p>Nothing is called that. Try a simpler word.</p>{/each}</div>
    {#if found.length > more}<button class="btn rest" onclick={() => (more += 60)}>Show more of {found.length}</button>{/if}
  </div>
</div>

<style>
  .start { position: fixed; inset: 0 0 0 96px; z-index: 5; overflow: auto; background: radial-gradient(60% 380px at 50% -80px, var(--glow-strong), transparent 75%) no-repeat, var(--ground); background-blend-mode: normal; outline: none; animation: up 0.25s ease-out; }
  :global([data-look="light"]) .start { background: radial-gradient(60% 340px at 50% -120px, var(--glow), transparent) no-repeat, var(--ground); }
  @keyframes up { from { opacity: 0; transform: translateY(14px); } }
  .in { max-width: 1200px; margin: 0 auto; padding: 44px 36px 60px; }
  header { display: flex; align-items: center; gap: 24px; }
  header > :global(svg) { width: 84px; height: 84px; flex: none; }
  h1 { font-size: clamp(30px, 4vw, 52px); letter-spacing: -0.03em; margin: 0; flex: 1; }
  .ask { display: flex; align-items: center; gap: 14px; height: 60px; margin: 28px 0 16px; padding: 0 10px 0 20px; border-radius: 24px; background: var(--ground); box-shadow: inset 0 0 0 1.5px var(--field-line); }
  .ask:focus-within { box-shadow: inset 0 0 0 2px var(--link); }
  .ask > :global(svg) { width: 23px; height: 23px; color: var(--accent); flex: none; }
  .ask input { flex: 1; min-width: 0; border: 0; background: none; outline: none; font-size: 18px; color: var(--bright); }
  .ask .btn { min-height: 40px; display: flex; align-items: center; gap: 8px; }
  .sizes { display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 10px; }
  .sizes > button, form { border: 0; display: flex; align-items: center; gap: 13px; height: 58px; padding: 0 15px; border-radius: 18px; background: var(--panel); text-align: left; min-width: 0; }
  .sizes > button:hover { background: var(--soft); }
  .sizes > button > :global(svg) { width: 25px; height: 25px; color: var(--steel); flex: none; }
  .sizes span { display: grid; line-height: 1.3; white-space: nowrap; }
  form { gap: 6px; padding: 0 8px 0 10px; } form input { width: 52px; border: 0; border-radius: 9px; background: var(--field); box-shadow: inset 0 0 0 1px var(--field-line); padding: 7px 4px; text-align: center; } form .btn { padding: 4px 12px; }
  h2 { font-size: 20px; margin: 0; } .in > h2 { margin: 32px 0 12px; }
  .line { display: flex; flex-wrap: wrap; align-items: center; gap: 10px 18px; margin: 32px 0 12px; } .line h2 { flex: 1; white-space: nowrap; }
  .chips { display: flex; gap: 7px; flex-wrap: wrap; } .chips .btn { min-height: 29px; padding: 3px 13px; font-size: 13px; }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 20px 18px; }
  .card { border: 0; background: none; padding: 0; display: grid; text-align: left; min-width: 0; align-content: start; }
  .frame { height: 148px; border-radius: 18px; overflow: hidden; background: var(--soft); display: grid; place-items: center; margin-bottom: 8px; transition: box-shadow 0.2s; }
  .card:hover .frame { box-shadow: 0 0 0 2px var(--accent); }
  img { display: block; max-width: 100%; max-height: 148px; width: 100%; height: 148px; object-fit: contain; }
  .card b { display: flex; align-items: center; gap: 10px; font-size: 14.5px; padding-left: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .card i { width: 7px; height: 7px; border-radius: 50%; background: var(--accent); box-shadow: 0 0 0 3px var(--glow); flex: none; }
  small { color: var(--muted); font-size: 12.5px; padding-left: 2px; } .sizes small { padding: 0; }
  .rest { margin-top: 22px; }
  @media (max-width: 860px) {
    .start { left: 0; z-index: 12; } .in { padding: 16px 16px 40px; }
    header { gap: 14px; flex-wrap: wrap; } header > :global(svg) { width: 52px; height: 52px; } h1 { font-size: 27px; } .close { order: -1; margin-left: auto; min-height: 44px; flex: none; } h1 { flex-basis: 60%; } header > :global(svg) { order: -2; }
    .ask { margin: 18px 0 14px; padding-left: 16px; } .ask input { font-size: 16px; } .ask .btn { min-height: 44px; }
    .sizes { grid-template-columns: 1fr 1fr; } .grid { grid-template-columns: 1fr 1fr; gap: 16px 12px; } .chips .btn { min-height: 40px; }
  }
</style>
