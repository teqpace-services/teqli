<script lang="ts">
  import { onMount } from "svelte";
  import type { TeqliPlayer } from "../../../bindings/web/player.js";
  import { editor } from "./editor.svelte";
  import Icon from "./Icon.svelte";
  import { boxOf, type Doc } from "./model";
  import { panels } from "./panels.svelte";
  import { OWN } from "./uses";
  import { screenOf } from "./project";

  let player: TeqliPlayer;
  let log = $state<{ id: number; text: string }[]>([]);
  let count = 0;
  const file = editor.file(), many = editor.many, start = editor.at; // play a copy: nothing here can change the design
  const all = new Map(Array.from({ length: 1 + (file.screens?.length ?? 0) }, (_, i) => screenOf(file, i)!).map((d) => [d.board.id, d]));
  let at = $state(start), over = $state(false), trail = $state.raw<string[]>([]), size = $state.raw(all.get(start)!.board as { width: number; height: number }), top = $state(0);
  let look = $state<"light" | "dark">(editor.dark ? "dark" : "light"), show = $state(false), slow = $state(false), calm = $state(matchMedia("(prefers-reduced-motion: reduce)").matches);
  const doc = $derived<Doc>(all.get(at)!), name = (id: string) => all.get(id)?.board.name ?? "";
  const way = $derived([...trail, at]);
  const phone = $derived(size.width <= 500 && size.height > size.width);
  let inputs = $state<Record<string, boolean | number>>({});
  const reset = () => (inputs = Object.fromEntries((all.get(at)!.inputs ?? []).map((i) => [i.id, i.default ?? (i.type === "number" ? 0 : false)])));
  reset();

  onMount(() => {
    const heard = (e: Event) => {
      const { node, event } = (e as CustomEvent<{ node: string; event: string }>).detail;
      log = [{ id: ++count, text: `${doc.nodes?.find((n) => n.id === node)?.name ?? node}: ${event}` }, ...log].slice(0, 5);
    };
    const arrived = (e: Event) => { const d = (e as CustomEvent<{ id: string; over: boolean }>).detail; at = d.id; over = d.over; trail = player.trail; size = player.size!; top = 0; reset(); };
    player.addEventListener("teqli", heard);
    player.addEventListener("screen", arrived);
    player.load(file, start).then(() => { if (!many) size = player.size!; }).catch((e) => { editor.playing = false; editor.say(String(e.message ?? e)); });
    return () => { player.removeEventListener("teqli", heard); player.removeEventListener("screen", arrived); };
  });
  $effect(() => { player.speed = slow ? 0.35 : 1; });
  $effect(() => { player.setInput("reduceMotion", calm); });
  const moved = () => { top = player.size?.top ?? 0; };

  function set(id: string, v: boolean | number) {
    inputs[id] = v;
    player.setInput(id, v);
  }
  const again = () => player.load(file, editor.home);
  async function backTo(i: number) { for (let n = trail.length - i; n > 0; n--) await player.back(); }
  const troubles = editor.troubles, stuck = troubles.filter((t) => t.kind === "stuck").length, lost = troubles.filter((t) => t.kind === "lost"), dead = troubles.filter((t) => t.kind === "dead");
  const linked = editor.all().some((p) => p.nodes?.some((n) => n.link));
  function mend(t: (typeof troubles)[number]) { editor.playing = false; editor.go(t.screen); if (t.node) { editor.select([t.node]); editor.openLife(); } }
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="play" class:many>
  {#if many && !panels.phone}
    <aside class="way">
      <h2>The way through</h2>
      <ol>{#each way as id, i}<li><button class:on={i === trail.length} aria-current={i === trail.length ? "step" : undefined} onclick={() => backTo(i)}><i>{i + 1}</i><span>{name(id)}{#if i === trail.length}<small>You are here</small>{/if}</span></button></li>{/each}</ol>
      <div class="row"><button class="btn" disabled={!trail.length} onclick={() => player.back()}><Icon name="back" />Back</button><button class="btn" onclick={again}>Start again</button></div>
    </aside>
  {/if}
  <div class="fit">
    <div class="body" class:phone style:aspect-ratio="{size.width} / {size.height}" style:--w="{size.width}px" style:--r={size.width / size.height} onwheel={moved} onpointermove={moved}>
      <teqli-player bind:this={player} theme={look}></teqli-player>
      {#if show && !over}<div class="hints" aria-hidden="true">{#each doc.nodes ?? [] as n (n.id)}{#if n.link || n.field || n.drag || n.behavior?.rules?.some((r) => "press" in r.when || "swipe" in r.when)}{@const b = boxOf(n)}<i style:left="{(b.x / size.width) * 100}%" style:top="{((b.y - top) / size.height) * 100}%" style:width="{(b.width / size.width) * 100}%" style:height="{(b.height / size.height) * 100}%"></i>{/if}{/each}</div>{/if}
    </div>
  </div>
  {#if many && !panels.phone}
    <aside class="watch">
      <h2>Watch it as</h2>
      <div class="switch" role="radiogroup" aria-label="Light or dark">{#each [["light", "Light"], ["dark", "Dark"]] as const as [id, label]}<button role="radio" aria-checked={look === id} onclick={() => (look = id)}>{label}</button>{/each}</div>
      <label class="turn"><span>Show what can be pressed</span><input type="checkbox" role="switch" bind:checked={show} /></label>
      <label class="turn"><span>Slowly</span><input type="checkbox" role="switch" bind:checked={slow} /></label>
      <label class="turn"><span>Calm, with less movement</span><input type="checkbox" role="switch" bind:checked={calm} /></label>
      <h2>Checks</h2>
      {#if !linked}<p class="hint">Nothing leads anywhere yet. Go back, select a button, and drag the dot beside it onto a screen.</p>
      {:else}
        {#if !lost.length}<p class="ok"><Icon name="good" />Every screen can be reached</p>{/if}
        {#if !stuck}<p class="ok"><Icon name="good" />Every screen has a way out</p>{/if}
        {#each [...lost, ...troubles.filter((t) => t.kind === "stuck"), ...dead].slice(0, 6) as t}<button class="bad" onclick={() => mend(t)}><Icon name="warn" /><span>{t.text}<b>{t.kind === "dead" ? "Link it now" : "Show me"}</b></span></button>{/each}
      {/if}
    </aside>
  {/if}
  <div class="bar">
    {#if many && panels.phone}<button class="btn" disabled={!trail.length} onclick={() => player.back()}>Back</button><b class="here">{name(at)}</b><button class="btn" onclick={again}>Start again</button>{/if}
    {#each (doc.inputs ?? []).filter((i) => !OWN.test(i.id)) as i (i.id)}
      {#if i.type === "boolean"}<label><input type="checkbox" checked={!!inputs[i.id]} onchange={(e) => set(i.id, e.currentTarget.checked)} /> {i.id}</label>
      {:else if i.type === "number"}<label>{i.id} <input class="n" type="number" value={inputs[i.id]} oninput={(e) => set(i.id, e.currentTarget.valueAsNumber || 0)} /></label>
      {:else}<button class="btn" onclick={() => player.scene?.setInput(i.id, true) && player.wake()}>{i.id}</button>{/if}
    {/each}
    {#if !many || !panels.phone}<div class="log" role="log" aria-label="Events sent to the app">
      {#if log.length}{#each log as l (l.id)}<span>{l.text}</span>{/each}
      {:else}<span class="quiet">Live. Move the pointer, press things.</span>{/if}
    </div>{/if}
  </div>
</div>

<style>
  .play { position: absolute; inset: 0; display: grid; grid-template: minmax(0, 1fr) auto / minmax(0, 1fr); }
  .many { grid-template-columns: 15.5rem minmax(0, 1fr) 16.75rem; } .many .bar { grid-column: 1 / -1; }
  .fit { min-height: 0; display: grid; place-items: center; padding: 1.5rem; container-type: size; }
  .many .fit { padding-top: 1.75rem; }
  .body { position: relative; width: min(100cqw, calc(100cqh * var(--r)), calc(var(--w) * 2)); box-shadow: 0 1.875rem 4.375rem -1.875rem rgb(0 8 18 / 0.7); }
  .phone { width: min(calc(100cqw - 1.25rem), calc((100cqh - 1.25rem) * var(--r)), calc(var(--w) * 1.4)); border-radius: 2.375rem; box-shadow: 0 0 0 0.5625rem #17101d, 0 0 0 0.625rem #46384f, 0 1.875rem 4.375rem -1.25rem rgb(0 8 18 / 0.7); }
  teqli-player { width: 100%; height: 100%; } .phone teqli-player { border-radius: 1.875rem; }
  .hints { position: absolute; inset: 0; overflow: hidden; pointer-events: none; } .hints i { position: absolute; border-radius: 0.75rem; background: rgb(255 112 80 / 0.22); box-shadow: 0 0 0 2px #ff7050; }
  aside { align-self: start; max-height: 100%; overflow: auto; margin: 0.875rem; padding: 1rem; border-radius: 1.375rem; background: var(--panel); } .watch { margin-top: 5.375rem; max-height: calc(100% - 6.25rem); }
  h2 { font-size: 1rem; margin: 0 0 0.625rem; } .watch h2:not(:first-child) { margin-top: 1.125rem; }
  ol { list-style: none; margin: 0 0 0.75rem; padding: 0; } li button { display: flex; gap: 0.6875rem; align-items: center; width: 100%; border: 0; border-radius: 0.8125rem; padding: 0.4375rem 0.5625rem; background: none; text-align: left; font-weight: 600; min-height: 2.625rem; } li button:hover { background: var(--soft); }
  li .on { background: var(--soft); color: var(--bright); } li i { flex: none; width: 1.5rem; height: 1.5rem; border-radius: 50%; background: var(--softer); display: grid; place-items: center; font-style: normal; font-size: 0.7812rem; } li .on i { background: var(--accent); color: var(--accent-ink); } li small { display: block; color: var(--muted); font-weight: 500; }
  .row { gap: 0.5rem; } .row .btn { display: flex; align-items: center; gap: 0.375rem; } .row :global(svg) { width: 1.0625rem; height: 1.0625rem; }
  .switch { margin-bottom: 0.625rem; display: flex; padding: 0.25rem; border-radius: 62.4375rem; background: var(--soft); } .switch button { flex: 1; border: 0; background: none; border-radius: 62.4375rem; min-height: 2.125rem; font-weight: 600; } .switch [aria-checked="true"] { background: var(--on); color: var(--on-ink); }
  .ok, .bad { display: flex; gap: 0.5625rem; align-items: flex-start; margin: 0; padding: 0.3125rem 0; text-align: left; } .ok :global(svg), .bad :global(svg) { width: 1.1875rem; height: 1.1875rem; flex: none; } .ok :global(svg) { color: var(--ok, #2f9e6b); } .bad :global(svg) { color: var(--warn); }
  .bad { border: 0; background: none; width: 100%; } .bad b { display: block; color: var(--link); } .bad:hover b { text-decoration: underline; }
  .bar { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem 1.125rem; min-height: 3.375rem; padding: 0.625rem 1.25rem; margin: 0 0.875rem 0.875rem; border-radius: 1.25rem; background: var(--panel); }
  .here { flex: 1; text-align: center; } .bar .btn { min-height: 2.75rem; }
  .bar label { display: flex; align-items: center; gap: 0.375rem; }
  .n { width: 4.375rem; border: 0; border-radius: 0.625rem; background: var(--field); box-shadow: inset 0 0 0 1px var(--field-line); padding: 0.375rem 0.625rem; }
  .log { display: flex; gap: 0.75rem; overflow: hidden; white-space: nowrap; }
  .log span + span { opacity: 0.5; }
  .quiet { color: var(--muted); }
  @media (max-width: 860px) { .many { grid-template-columns: minmax(0, 1fr); } }
</style>
