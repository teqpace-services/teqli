<script lang="ts">
  import { onMount } from "svelte";
  import { coloursIn, fromHsv, readHex, toHsv } from "./colours";
  import { contrast } from "./looks";
  import { editor } from "./editor.svelte";
  import Icon from "./Icon.svelte";
  import { isStandard, usual } from "./style";
  import { styler } from "./styler.svelte";
  import { panels } from "./panels.svelte";

  const at = editor.picking!;
  const ICONS = { plain: "rect", gradient: "gradient", soft: "soft", picture: "image" } as const;
  let box: HTMLElement;
  let x = $state(at.x), y = $state(at.y);
  const value = $derived(at.value());
  // Grey has no hue and black no strength, so what was chosen is kept here while it's being moved.
  const first = at.value();
  let [h, s, v, a] = $state.raw(toHsv(first ?? "#FF7A5C"));
  let last = first;
  $effect(() => { if (value && value !== last) { last = value; const n = toHsv(value); if (fromHsv(h, s, v, a) !== value) { h = n[1] && n[2] ? n[0] : h; s = n[1]; v = n[2]; a = n[3]; } } });
  const pure = $derived(fromHsv(h, 1, 1)), solid = $derived(fromHsv(h, s, v));

  onMount(() => {
    const was = document.activeElement as HTMLElement | null;
    if (!panels.phone) {
      x = Math.max(10, Math.min(at.x, innerWidth - box.offsetWidth - 10));
      y = Math.max(10, Math.min(at.y, innerHeight - box.offsetHeight - 10));
    }
    box.focus({ preventScroll: true });
    return () => was?.focus?.({ preventScroll: true });
  });
  function put() { last = fromHsv(h, s, v, at.solid ? 1 : a); at.set(last); }
  function pick(c: string) { [h, s, v, a] = toHsv(c); last = c; at.set(c); }
  function square(e: PointerEvent & { currentTarget: HTMLElement }) {
    const el = e.currentTarget, r = el.getBoundingClientRect();
    el.setPointerCapture(e.pointerId);
    const move = (m: PointerEvent) => { s = Math.min(1, Math.max(0, (m.clientX - r.x) / r.width)); v = 1 - Math.min(1, Math.max(0, (m.clientY - r.y) / r.height)); put(); };
    move(e);
    el.addEventListener("pointermove", move);
    el.addEventListener("lostpointercapture", () => el.removeEventListener("pointermove", move), { once: true });
  }
  function keys(e: KeyboardEvent) {
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
    if (!d) return;
    e.preventDefault();
    const by = e.shiftKey ? 0.1 : 0.01;
    s = Math.min(1, Math.max(0, s + d[0] * by)); v = Math.min(1, Math.max(0, v + d[1] * by)); put();
  }
  const Dropper = (window as unknown as { EyeDropper?: new () => { open(): Promise<{ sRGBHex: string }> } }).EyeDropper;
  const drop = () => new Dropper!().open().then((r) => pick(readHex(r.sRGBHex)!), () => {});
  const ours = $derived.by(() => { const y = editor.styling ? styler.sheet.style : editor.doc.style ?? usual.now?.style, t = (id: string) => editor.doc.tokens?.find((x) => x.id === id)?.value; return [...new Set([...(y ? [y.primary, y.secondary, y.background, y.text] : []), ...["soft", "card", "quiet"].map(t), ...(editor.doc.tokens ?? []).filter((x) => x.type === "color" && !isStandard(editor.doc.style, x.id)).map((x) => x.value)].filter((v): v is string => typeof v === "string"))].slice(0, 16); });
  const here = $derived(coloursIn(editor.doc, 10));
  const words = $derived.by(() => {
    if (a < 0.98) return null;
    const white = contrast("#FFFFFF", solid), dark = contrast("#1D1B29", solid);
    return white >= 4.5 ? "White words are easy to read on it" : dark >= 4.5 ? "Dark words are easy to read on it" : "Words are hard to read on it";
  });
  const close = () => (editor.picking = null);
</script>

<svelte:window onpointerdowncapture={(e) => { const t = e.target as Element; if (!box.contains(t) && !t.closest?.(".menu")) close(); }} />

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<div class="picker" class:phone={panels.phone} role="dialog" aria-label="{at.label} colour" tabindex="-1" bind:this={box} style:left="{x}px" style:top="{y}px"
  onkeydown={(e) => { if (e.key === "Escape") { e.stopPropagation(); close(); } else if ((e.target as Element).closest("input") || e.key.startsWith("Arrow")) e.stopPropagation(); }}>
  {#if panels.phone}<div class="title"><h2>{at.label}</h2><button class="btn" onclick={close}>Done</button></div>{/if}
  {#if at.kinds}
    <div class="seg" role="group" aria-label="Kind of fill">{#each at.kinds as k}<button aria-pressed={k.on} aria-label={k.name} title={k.name} onclick={() => { close(); k.run(); }}><Icon name={ICONS[k.id]} /></button>{/each}</div>
  {/if}
  <div class="square" style:background="linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, {pure})" role="slider" tabindex="0" aria-label="How strong and how bright" aria-valuetext="{Math.round(s * 100)}% strong, {Math.round(v * 100)}% bright" aria-valuenow={Math.round(s * 100)} onpointerdown={square} onkeydown={keys}>
    <i style:left="{s * 100}%" style:top="{(1 - v) * 100}%" style:background={solid}></i>
  </div>
  <input class="hue" type="range" min="0" max="359" aria-label="Hue" value={h} style:--now={pure} oninput={(e) => { h = +e.currentTarget.value; put(); }} />
  {#if !at.solid}<input class="clear" type="range" min="0" max="1" step="0.01" aria-label="How solid" value={a} style:--now={solid} oninput={(e) => { a = +e.currentTarget.value; put(); }} />{/if}
  <div class="row">
    {#if Dropper}<button class="btn icon" aria-label="Pick a colour from the screen" title="Pick a colour from the screen" onclick={drop}><Icon name="pick" /></button>{/if}
    <label class="field hex"><span>Hex</span><input aria-label="Hex code" spellcheck="false" value={value ?? ""} onchange={(e) => { const c = readHex(e.currentTarget.value); if (c) pick(c); else e.currentTarget.value = value ?? ""; }} /></label>
    {#if !at.solid}<label class="field per"><input aria-label="Percent solid" inputmode="numeric" value="{Math.round(a * 100)}%" onchange={(e) => { const n = parseFloat(e.currentTarget.value); if (n >= 0) { a = Math.min(1, n / 100); put(); } e.currentTarget.value = `${Math.round(a * 100)}%`; }} /></label>{/if}
  </div>
  {#each [["Your style", ours], ["In this design", here]] as const as [name, list]}
    {#if list.length}<h3>{name}</h3><div class="dots">{#each list as c}<button style:background={c} class:on={value === c.toUpperCase()} aria-label={c} title={c} onclick={() => pick(c.toUpperCase())}></button>{/each}</div>{/if}
  {/each}
  {#if words}<p class:poor={words.startsWith("Words")}><Icon name={words.startsWith("Words") ? "eye" : "check"} />{words}</p>{/if}
</div>

<style>
  .picker { position: fixed; z-index: 45; width: 17.625rem; max-height: calc(100vh - 1.25rem); overflow: auto; padding: 0.8125rem; border-radius: 1.375rem; background: var(--dialog); box-shadow: 0 0 0 1px var(--line), var(--shadow); outline: none; display: grid; gap: 0.625rem; animation: in 0.14s ease-out; }
  @keyframes in { from { opacity: 0; transform: scale(0.97); } }
  .square { position: relative; height: 9.375rem; border-radius: 0.9375rem; touch-action: none; cursor: crosshair; }
  .square i { position: absolute; width: 1.125rem; height: 1.125rem; margin: -0.5625rem; border-radius: 50%; border: 0.1875rem solid #fff; box-shadow: 0 1px 0.3125rem rgb(0 0 0 / 0.5); pointer-events: none; }
  input[type="range"] { height: 1.125rem; }
  input[type="range"]::-webkit-slider-runnable-track { height: 0.75rem; border-radius: 0.375rem; }
  input[type="range"]::-moz-range-track { height: 0.75rem; border-radius: 0.375rem; }
  input[type="range"]::-webkit-slider-thumb { width: 1.125rem; height: 1.125rem; margin-top: -0.1875rem; background: var(--now); border-color: #fff; box-shadow: 0 1px 0.25rem rgb(0 0 0 / 0.5); }
  input[type="range"]::-moz-range-thumb { background: var(--now); border-color: #fff; }
  .hue::-webkit-slider-runnable-track { background: linear-gradient(90deg, red, #ff0, #0f0, #0ff, #00f, #f0f, red); }
  .hue::-moz-range-track { background: linear-gradient(90deg, red, #ff0, #0f0, #0ff, #00f, #f0f, red); }
  .clear::-webkit-slider-runnable-track { background: linear-gradient(90deg, var(--softer), var(--now)); }
  .clear::-moz-range-track { background: linear-gradient(90deg, var(--softer), var(--now)); }
  .row .btn { border-radius: 0.6875rem; }
  .hex { flex: 1; } .per { width: 4rem; flex: none; } .per input { text-align: center; }
  h3 { margin: 2px 0 -0.1875rem; font: 600 0.7812rem/1.3 "Public Sans", sans-serif; letter-spacing: 0; color: var(--muted); }
  .dots { display: flex; flex-wrap: wrap; gap: 0.375rem; }
  .dots button { width: 1.9375rem; height: 1.9375rem; border: 0; padding: 0; border-radius: 0.625rem; box-shadow: inset 0 0 0 1px rgb(128 110 140 / 0.45); transition: transform 0.15s; }
  .dots button:hover { transform: scale(1.1); }
  .dots .on { box-shadow: 0 0 0 2px var(--dialog), 0 0 0 0.25rem var(--accent); }
  p { margin: 0; display: flex; align-items: center; gap: 0.5rem; font-size: 0.8125rem; color: var(--good); }
  p.poor { color: var(--warn); }
  p :global(svg) { width: 1.0625rem; height: 1.0625rem; }
  .phone { left: 0 !important; right: 0; top: auto !important; bottom: 0; width: auto; border-radius: 1.625rem 1.625rem 0 0; padding: 1rem 1rem 1.5rem; animation: sheet 0.22s ease-out; }
  @keyframes sheet { from { transform: translateY(30%); } }
  .title { display: flex; align-items: center; } .title h2 { flex: 1; margin: 0; font-size: 1.25rem; } .title .btn { min-height: 2.75rem; padding-inline: 1.25rem; }
  .phone .dots button { width: 2.75rem; height: 2.75rem; }
</style>
