<script lang="ts">
  import { onMount } from "svelte";
  import { documentSvg } from "../../../bindings/web/player.js";
  import { applyBrand, type Brand, loadBrand } from "./brand";
  import { settle } from "./compose";
  import { editor } from "./editor.svelte";
  import type { Doc } from "./model";
  import { CATEGORIES, TEMPLATES } from "./template-list";
  import { build, type Size, SIZES, type Template } from "./templates";

  const { use }: { use: (doc: Doc) => void } = $props();
  let category = $state(""), size = $state<Size | "">(""), search = $state(""), branded = $state(false);
  let brand = $state.raw<Brand | null>(null);
  let box: HTMLElement;
  onMount(async () => { box.querySelector("input")?.focus(); brand = await loadBrand(); });

  const shown = $derived(TEMPLATES.filter((t) => (!category || t.category === category) &&
    search.toLowerCase().split(/\s+/).every((w) => `${t.name} ${t.category} ${t.words.title} ${SIZES[t.size][0]}`.toLowerCase().includes(w))));

  const make = async (t: Template) => {
    const doc = await build(t, size || t.size);
    if (branded && brand) applyBrand(doc, brand);
    return doc;
  };
  async function pick(t: Template) {
    try { use(await make(t)); } catch { editor.say("That template couldn't be made. Check your connection."); }
  }

  /** Draws a template's picture when it comes into view, and again when its size or colours change. */
  function thumb(img: HTMLImageElement, arg: { t: Template; key: string }) {
    let seen = false, drawn = "";
    const draw = async () => {
      if (!seen || drawn === arg.key) return;
      const key = (drawn = arg.key);
      const doc = await make(arg.t).catch(() => null);
      if (!doc || key !== arg.key) return;
      settle(doc);
      img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(documentSvg(doc))}`;
    };
    const eye = new IntersectionObserver(([e]) => { if (e.isIntersecting) { seen = true; draw(); } }, { rootMargin: "300px" });
    eye.observe(img);
    return { update(next: typeof arg) { arg = next; draw(); }, destroy: () => eye.disconnect() };
  }
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div class="sheet" role="dialog" aria-modal="true" aria-label="Templates" bind:this={box}>
  <div class="top">
    <h1>Start from a template</h1>
    <input type="search" aria-label="Search templates" placeholder="Search {TEMPLATES.length} templates" bind:value={search} />
    <select aria-label="Size" bind:value={size}>
      <option value="">Its own size</option>
      {#each Object.entries(SIZES) as [id, [name]]}<option value={id}>{name}</option>{/each}
    </select>
    <label><input type="checkbox" bind:checked={branded} /> In my brand's colours</label>
    <button class="btn" onclick={() => (editor.choosing = false)}>Close</button>
  </div>
  <div class="cats" role="group" aria-label="Kind">
    {#each ["", ...CATEGORIES] as c}<button class="btn" class:on={category === c} aria-pressed={category === c} onclick={() => (category = c)}>{c || "All"}</button>{/each}
  </div>
  <div class="grid">
    {#each shown as t (t.id)}
      {@const s = SIZES[size || t.size]}
      <button class="card" onclick={() => pick(t)}>
        <span class="frame"><img alt="" use:thumb={{ t, key: `${size}${branded}` }} style:aspect-ratio="{s[1]} / {s[2]}" class:tall={s[2] > s[1]} /></span>
        <b>{t.name}</b><span class="what">{s[0]}</span>
      </button>
    {:else}<p>Nothing is called that. Try a simpler word.</p>{/each}
  </div>
</div>

<style>
  .sheet { position: fixed; inset: 0; background: var(--panel); z-index: 20; display: flex; flex-direction: column; }
  .top { display: flex; flex-wrap: wrap; align-items: center; gap: 10px 14px; padding: 14px 20px 8px; }
  h1 { font-size: 18px; margin: 0 auto 0 0; }
  .top > input, .top select { border: 1px solid var(--line); border-radius: 6px; padding: 6px 10px; background: var(--panel); }
  .top > input { width: 220px; }
  .cats { display: flex; gap: 6px; flex-wrap: wrap; padding: 4px 20px 12px; border-bottom: 1px solid var(--line); }
  .grid { flex: 1; overflow: auto; display: grid; grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); gap: 20px 16px; padding: 20px; align-content: start; background: var(--field); }
  .card { border: 0; background: none; padding: 0; text-align: left; display: grid; gap: 2px; min-width: 0; }
  .frame { height: 210px; display: grid; place-items: center; background: var(--stage); border-radius: 8px; padding: 12px; margin-bottom: 6px; overflow: hidden; }
  .card:hover .frame { outline: 2px solid var(--navy); }
  img { display: block; width: 100%; max-height: 186px; background: #fff; object-fit: contain; box-shadow: 0 1px 4px rgb(1 27 51 / 0.2); }
  img.tall { height: 186px; width: auto; }
  .what { color: var(--muted); }
</style>
