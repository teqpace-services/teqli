<script lang="ts">
  import { editor, parse } from "./editor.svelte";
  import { pickFiles } from "./files";
  import Icon from "./Icon.svelte";
  import Mascot from "./Mascot.svelte";
  import { readImage } from "./media";
  import type { Doc } from "./model";
  import { toHsv } from "./colours";
  import { recent } from "./recent";
  import { asSheet, loadStyles, mix, READY, resolved, type Sheet, sheetOf } from "./style";
  import StyleSample from "./StyleSample.svelte";
  import { styler } from "./styler.svelte";
  import { onMount } from "svelte";

  const ready: [Sheet, string][] = READY.map(([style, about]) => [{ style, tokens: resolved(style) }, about]);
  const cards = $derived<[Sheet, string, string][]>([...styler.saved.map((s, i): [Sheet, string, string] => [asSheet(s), i ? "Saved by you" : "Your last saved style", s.id]), ...ready.map(([s, a]): [Sheet, string, string] => [s, a, ""])]);
  let at = $state(0), designs = $state(false);
  const list = recent.list().filter((r) => r.id !== editor.id);
  const close = () => (styler.starting = false);
  function take(s: Sheet, advanced = false) { styler.load(s); styler.advanced = advanced; close(); }
  async function attempt(job: () => Promise<unknown>) { try { await job(); } catch (e) { editor.say(e instanceof Error ? e.message : String(e)); } }

  /** The strongest colours in a picture: the one there is most of, and one clearly different. */
  const picture = () => attempt(async () => {
    const [f] = await pickFiles("image/png,image/jpeg,image/webp,image/svg+xml");
    if (!f) return;
    const pic = await readImage(f, f.name), img = new Image();
    img.src = `data:${pic.type};base64,${pic.data}`;
    await img.decode();
    const c = document.createElement("canvas"), pen = c.getContext("2d", { willReadFrequently: true })!;
    c.width = c.height = 64; pen.drawImage(img, 0, 0, 64, 64);
    const d = pen.getImageData(0, 0, 64, 64).data, bins = new Map<number, { n: number; r: number; g: number; b: number }>();
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] < 128) continue;
      const hex = `#${[d[i], d[i + 1], d[i + 2]].map((v) => v.toString(16).padStart(2, "0")).join("")}`, [h, s, v] = toHsv(hex);
      if (s < 0.25 || v < 0.15) continue;
      const k = Math.round(h / 20) % 18, b = bins.get(k) ?? { n: 0, r: 0, g: 0, b: 0 }, w = s * v;
      b.n += w; b.r += d[i] * w; b.g += d[i + 1] * w; b.b += d[i + 2] * w; bins.set(k, b);
    }
    const strong = [...bins].sort((a, b) => b[1].n - a[1].n).map(([k, b]) => ({ k, c: `#${[b.r, b.g, b.b].map((v) => Math.round(v / b.n).toString(16).padStart(2, "0")).join("")}`.toUpperCase() }));
    if (!strong.length) throw new Error("That picture is black, white or grey. Choose one with some colour in it.");
    const primary = strong[0].c, other = strong.find((x) => Math.min(Math.abs(x.k - strong[0].k), 18 - Math.abs(x.k - strong[0].k)) >= 3), style = { ...READY[0][0], name: f.name.replace(/\.\w+$/, "").slice(0, 40), primary, secondary: other?.c ?? READY[0][0].secondary, text: mix(primary, "#0B0A12", 0.82), logos: [pic] };
    take({ style, tokens: resolved(style) });
  });
  const from = (doc: Doc) => take(sheetOf(doc));
  const file = () => attempt(async () => { const [f] = await pickFiles(".json,.teq,application/json"); if (f) from(await parse(await f.text())); });
  let box: HTMLElement;
  onMount(() => { box.focus(); loadStyles(); });
</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div class="veil" onclick={(e) => { if (e.target === e.currentTarget) close(); }}>
  <div class="box" role="dialog" aria-modal="true" aria-label="Start from a style" tabindex="-1" bind:this={box} onkeydown={(e) => { if (e.key === "Escape") { e.stopPropagation(); close(); } }}>
    <header><Mascot /><div><h2>Start from a style</h2><p>Each one is complete. Change only what you want to.</p></div><button class="btn" onclick={close}>Not now</button></header>
    <div class="cards" role="radiogroup" aria-label="Styles">
      {#each cards as [s, about, id], i}
        <div class="card" class:on={at === i}><button role="radio" aria-checked={at === i} aria-label={s.style.name} onclick={() => (at = i)} ondblclick={() => take(s)}><StyleSample style={s.style} tokens={s.tokens} brief /><span><b>{s.style.name}</b><small>{about}</small></span></button>
          {#if id}<button class="tiny" aria-label="Forget {s.style.name}" title="Forget this style. Designs that use it keep it" onclick={() => { styler.forget(id); at = 0; }}><Icon name="trash" /></button>{/if}</div>
      {/each}
    </div>
    <div class="ways">
      <button onclick={picture}><Icon name="image" two /><span><b>From a logo or picture</b><small>We pick out the colours for you</small></span></button>
      <button onclick={() => (designs = !designs)} aria-expanded={designs} disabled={!list.length}><Icon name="folder" two /><span><b>From a design you have</b><small>{list.length ? "Its colours and letters become names" : "You have no others yet"}</small></span></button>
      <button onclick={file}><Icon name="file" two /><span><b>From a .teq file</b><small>A style someone sent you</small></span></button>
    </div>
    {#if designs}<div class="designs">{#each list as r (r.id)}<button class="btn" onclick={() => attempt(async () => { const d = await recent.open(r.id); if (d) from(d); })}>{r.name}</button>{/each}</div>{/if}
    <footer><p>You can change to another one later. Drawings that use the names change with it.</p><button class="btn" onclick={() => take(cards[at][0], true)}>Open Advanced</button><button class="btn main" onclick={() => take(cards[at][0])}><Icon name="check" />Start with this</button></footer>
  </div>
</div>

<style>
  .veil { position: absolute; inset: 0; z-index: 5; display: grid; place-items: center; background: var(--scrim); padding: 0.875rem; } .box { width: min(66.25rem, 100%); max-height: 100%; overflow: auto; background: var(--dialog); border-radius: 1.75rem; padding: 1.625rem 1.75rem; box-shadow: 0 0 0 1px var(--line), var(--shadow); animation: rise 0.28s cubic-bezier(0.2, 1.2, 0.4, 1); outline: none; } @keyframes rise { from { opacity: 0; transform: translateY(0.875rem) scale(0.98); } }
  header { display: flex; align-items: center; gap: 1rem; margin-bottom: 1.25rem; } header div { flex: 1; } h2 { font-size: 1.625rem; margin: 0; } p { margin: 0; color: var(--muted); } small { color: var(--muted); display: block; }
  .cards { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 0.875rem; } .card { position: relative; border-radius: 1.375rem; background: var(--soft); overflow: clip; } .card > button:first-child { width: 100%; height: 100%; border: 0; padding: 0; background: none; text-align: left; display: flex; flex-direction: column; } .card.on { outline: 2.5px solid var(--accent); outline-offset: 1px; } .card > button > span { padding: 0.75rem 1rem 0.875rem; } .card .tiny { position: absolute; right: 0.5rem; bottom: 0.875rem; }
  .ways { display: grid; grid-template-columns: repeat(3, 1fr); gap: 0.75rem; margin: 0.875rem 0; } .ways button { display: flex; align-items: center; gap: 0.8125rem; text-align: left; border: 0; border-radius: 1.0625rem; background: var(--soft); padding: 0.8125rem 1rem; } .ways button:hover:not(:disabled) { background: var(--softer); } .ways :global(svg) { width: 1.5rem; flex: none; color: var(--steel); }
  .designs { display: flex; flex-wrap: wrap; gap: 0.5rem; margin-bottom: 0.875rem; } footer { display: flex; align-items: center; gap: 0.625rem; } footer p { flex: 1; } footer .btn { min-height: 2.75rem; padding: 0 1.25rem; display: inline-flex; align-items: center; gap: 0.5rem; }
  @media (max-width: 860px) { .veil { padding: 0; } .box { height: 100%; border-radius: 1.375rem; padding: 1rem 0.875rem; } .cards { grid-template-columns: 1fr 1fr; gap: 0.625rem; } .ways { grid-template-columns: 1fr; gap: 0.5rem; } footer { flex-wrap: wrap; position: sticky; bottom: -1rem; background: var(--dialog); padding: 0.625rem 0 0.875rem; } footer p { flex: 1 1 100%; } footer .btn { flex: 1; justify-content: center; } header :global(svg) { display: none; } h2 { font-size: 1.3125rem; } header .btn { min-height: 2.75rem; } }
</style>
