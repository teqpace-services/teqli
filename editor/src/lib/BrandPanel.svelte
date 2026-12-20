<script lang="ts">
  import Section from "./Section.svelte";
  import { onMount } from "svelte";
  import { ALIVE } from "./alive";
  import Moves from "./Moves.svelte";
  import PanelHead from "./PanelHead.svelte";
  import { addLogo, applyBrand, applyMoves, type Brand, loadBrand, saveBrand, START } from "./brand";
  import ColorField from "./ColorField.svelte";
  import { contrast } from "./looks";
  import { editor } from "./editor.svelte";
  import { history } from "./history.svelte";
  import { pickFiles } from "./files";
  import { readFont, readImage } from "./media";
  import { clone, readableOn } from "./model";

  let brand = $state<Brand>({ ...START, logos: [] });
  let ready = $state(false);
  onMount(async () => { brand = await loadBrand(); ready = true; });
  function set(patch: Partial<Brand>) {
    Object.assign(brand, patch);
    saveBrand($state.snapshot(brand) as Brand).catch(() => editor.say("This browser couldn't keep your brand. The pictures may be too large."));
  }
  const COLOURS = [["main", "Main"], ["accent", "Accent"], ["paper", "Page"], ["ink", "Words"]] as const;
  const poor = $derived(contrast(brand.ink, brand.paper) < 4.5);

  async function attempt(job: () => Promise<unknown>) { try { await job(); } catch (e) { editor.say(e instanceof Error ? e.message : String(e)); } }
  const logo = () => attempt(async () => {
    const files = await pickFiles("image/png,image/jpeg,image/webp,image/svg+xml", true);
    const logos = await Promise.all(files.map((f) => readImage(f, f.name)));
    if (logos.length) set({ logos: [...brand.logos, ...logos] });
  });
  const font = () => attempt(async () => {
    const files = await pickFiles(".ttf,.otf", true);
    if (files.length) set({ font: await Promise.all(files.map(readFont)) });
  });
  const apply = () => attempt(async () => {
    const b = clone($state.snapshot(brand) as Brand);
    for (const f of b.font ?? []) await editor.addFont(f);
    history.keep("Before the new colours");
    editor.changeAll((d) => { applyBrand(d, b); applyMoves(d, b); });
    editor.say(editor.doc.nodes?.some((n) => n.tokens) ? editor.many ? "Your brand is on every screen." : "Your brand is on this design." : "Your colours are ready: choose one under any colour to use it.");
  });
</script>

<PanelHead title="Brand" />
{#if ready}
<div class="top">
  <div class="preview" style:background={brand.paper} style:color={poor ? readableOn(brand.paper) : brand.ink} style:font-family={brand.font?.length ? `"${brand.font[0].family}"` : undefined}>
    {#if brand.logos[0]}<img src="data:{brand.logos[0].type};base64,{brand.logos[0].data}" alt="" />{:else}<b>{brand.name}</b>{/if}
    <span>{#if brand.logos[0]}{brand.name}{/if}</span><u style:background={brand.main} style:color={readableOn(brand.main)}>Say hello</u><i style:background={brand.accent}></i>
  </div>
  <button class="btn go" onclick={apply}>Put my brand on this design</button>
</div>
<Section title="Colours" id="brand-colours">
  {#each COLOURS as [key, label]}<ColorField {label} value={brand[key]} set={(v) => set({ [key]: v! })} />{/each}
  {#if poor}<p class="hint">Those words are hard to read on that page colour, so black or white will be used.</p>{/if}
</Section>
<Section title="Letters" id="brand-letters">
  <label class="field"><span>Name</span><input aria-label="Brand name" value={brand.name} onchange={(e) => set({ name: e.currentTarget.value.trim() || "My brand" })} /></label>
  <div class="row gap"><button class="btn" onclick={font}>{brand.font?.length ? brand.font[0].family : "Add your font…"}</button>
    {#if brand.font?.length}<button class="btn" onclick={() => set({ font: undefined })}>Remove</button>{/if}</div>
</Section>
<Section title="How we move" id="brand-moves">
  <div class="move"><Moves id={brand.life || "none"} /><span>Our buttons are <select class="pill" aria-label="Our buttons are" value={brand.life ?? ""} onchange={(e) => set({ life: e.currentTarget.value || undefined })}><option value="">still</option>{#each ALIVE.filter((a) => a.group === "Around people") as a}<option value={a.id}>{a.name.toLowerCase()}</option>{/each}</select></span></div>
  <div class="move"><Moves id={brand.enter || "none"} /><span>Things come in <select class="pill" aria-label="Things come in like this" value={brand.enter ?? ""} onchange={(e) => set({ enter: e.currentTarget.value || undefined })}><option value="">just there</option>{#each ALIVE.filter((a) => a.group === "Comes in") as a}<option value={a.id}>{a.name.toLowerCase()}</option>{/each}</select>{brand.enter ? ", one by one" : ""}</span></div>
  <p class="hint">Putting your brand on a design gives it these too. What is alive already keeps its own.</p>
</Section>
<Section title="Logos">
  <div class="logos">
    {#each brand.logos as l, i}
      <div><button class="logo" title="Put it on the design" aria-label="Put logo {i + 1} on the design" onclick={() => { let id = ""; editor.change((d) => { id = addLogo(d, clone($state.snapshot(l))); }); editor.select([id]); }}><img src="data:{l.type};base64,{l.data}" alt={l.name ?? "Logo"} /></button>
        <button class="btn" aria-label="Remove logo {i + 1}" onclick={() => set({ logos: brand.logos.filter((_, j) => j !== i) })}>Remove</button></div>
    {/each}
  </div>
  <button class="btn" onclick={logo}>Add a logo…</button>
  <p class="hint">Your brand is kept on this computer only.</p>
</Section>
{/if}

<style>
  .gap { margin-top: 8px; }
  .top { padding: 4px 16px 10px; display: grid; gap: 10px; }
  .preview { position: relative; overflow: hidden; height: 112px; border-radius: 17px; padding: 14px; display: grid; justify-items: start; align-content: space-between; grid-template-rows: auto auto 1fr; box-shadow: inset 0 0 0 1px var(--line); }
  .preview b { font-size: 19px; } .preview img { height: 26px; max-width: 120px; object-fit: contain; } .preview span { font-weight: 600; font-size: 13px; }
  .preview u { text-decoration: none; font-weight: 600; font-size: 13px; padding: 6px 14px; border-radius: 12px; align-self: end; }
  .preview i { position: absolute; right: -22px; bottom: -22px; width: 84px; height: 84px; border-radius: 50%; }
  .move { display: flex; align-items: center; gap: 12px; padding: 5px 0; color: var(--ink); }
  .pill { border: 0; border-radius: 9px; background-color: var(--softer) !important; color: var(--bright); font-weight: 600; min-height: 28px; padding: 3px 25px 3px 10px !important; background-position: right 7px center !important; field-sizing: content; }
  .logos { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-bottom: 8px; }
  .logos div { display: grid; gap: 4px; }
  .logo { border: 0; border-radius: 16px; background: var(--soft); height: 80px; padding: 8px; }
  .logo:hover { background: var(--softer); }
  .logo img { max-width: 100%; max-height: 100%; display: block; margin: auto; }
</style>
