<script lang="ts">
  import { onMount } from "svelte";
  import { addLogo, applyBrand, type Brand, loadBrand, saveBrand, START } from "./brand";
  import ColorField from "./ColorField.svelte";
  import { contrast } from "./looks";
  import { editor } from "./editor.svelte";
  import { pickFiles } from "./files";
  import { readFont, readImage } from "./media";
  import { clone } from "./model";

  let brand = $state<Brand>({ ...START, logos: [] });
  let ready = $state(false);
  onMount(async () => { brand = await loadBrand(); ready = true; });
  function set(patch: Partial<Brand>) {
    Object.assign(brand, patch);
    saveBrand($state.snapshot(brand) as Brand).catch(() => editor.say("This browser couldn't keep your brand. The pictures may be too large."));
  }
  const COLOURS = [["main", "Main"], ["accent", "Accent"], ["paper", "Page"], ["ink", "Text"]] as const;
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
    editor.change((d) => applyBrand(d, b));
    editor.say(editor.doc.nodes?.some((n) => n.tokens) ? "Your brand is on this design." : "Your colours are ready: choose one under any colour to use it.");
  });
</script>

{#if ready}
<section class="section">
  <h2>Your brand</h2>
  <label class="field"><span>Name</span><input aria-label="Brand name" value={brand.name} onchange={(e) => set({ name: e.currentTarget.value.trim() || "My brand" })} /></label>
  <div class="gap">{#each COLOURS as [key, label]}<ColorField {label} value={brand[key]} set={(v) => set({ [key]: v! })} />{/each}</div>
  {#if poor}<p class="hint">That text colour is hard to read on that page colour, so black or white will be used.</p>{/if}
  <div class="row gap"><button class="btn" onclick={font}>{brand.font?.length ? `Font: ${brand.font[0].family}` : "Add your font…"}</button>
    {#if brand.font?.length}<button class="btn" onclick={() => set({ font: undefined })}>Remove</button>{/if}</div>
  <div class="row gap"><button class="btn go" onclick={apply}>Put my brand on this design</button></div>
  <p class="hint">Works at its best on designs made from a template: every colour changes at once. Undo takes it off.</p>
</section>
<section class="section">
  <h2>Logos</h2>
  <div class="logos">
    {#each brand.logos as l, i}
      <div><button class="logo" title="Put it on the design" aria-label="Put logo {i + 1} on the design" onclick={() => { let id = ""; editor.change((d) => { id = addLogo(d, clone($state.snapshot(l))); }); editor.select([id]); }}><img src="data:{l.type};base64,{l.data}" alt={l.name ?? "Logo"} /></button>
        <button class="btn" aria-label="Remove logo {i + 1}" onclick={() => set({ logos: brand.logos.filter((_, j) => j !== i) })}>Remove</button></div>
    {/each}
  </div>
  <button class="btn" onclick={logo}>Add a logo…</button>
  <p class="hint">Your brand is kept on this computer only.</p>
</section>
{/if}

<style>
  .gap { margin-top: 8px; }
  .go { background: var(--red); border-color: var(--red); color: #fff; font-weight: 600; }
  .go:hover:not(:disabled) { background: #a11c22; }
  .logos { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-bottom: 8px; }
  .logos div { display: grid; gap: 4px; }
  .logo { border: 1px solid var(--line); border-radius: 8px; background: var(--field); height: 72px; padding: 8px; }
  .logo:hover { border-color: var(--navy); }
  .logo img { max-width: 100%; max-height: 100%; display: block; margin: auto; }
</style>
