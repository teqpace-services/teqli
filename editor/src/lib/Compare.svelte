<script lang="ts">
  import type { TeqliPlayer } from "../../../bindings/web/player.js";
  import { type Change, compare } from "./compare";
  import { editor } from "./editor.svelte";
  import { history } from "./history.svelte";
  import Icon from "./Icon.svelte";
  import { boxOf, type Doc } from "./model";
  import { panels } from "./panels.svelte";
  import { type Project, split } from "./project";
  import { pictureOf } from "./still";

  /** Two versions beside each other, what changed between them, and both moving at once. */
  let two = $state.raw<[Project, Project] | null>(null), chosen = $state(editor.at), over = $state(false), cutAt = $state(50), playing = $state(false), hover = $state(""), turn = $state(0);
  const pair = $derived(history.pair!), names = $derived([pair.a, pair.b].map((id) => history.label(history.byId(id))));
  $effect(() => {
    const { a, b } = pair; void turn;
    let old = false;
    Promise.all([history.doc(a), history.doc(b)]).then(([x, y]) => { if (!old) two = [split(x), split(y)]; }, () => { editor.say("That version couldn't be opened."); history.pair = null; });
    return () => { old = true; };
  });
  const changes = $derived(two ? compare(...two) : []);
  const ids = $derived(two ? [...new Set([...two[1].pages, ...two[0].pages].flatMap((p) => p.screens))] : []);
  const first = $derived(changes.find((c) => c.screen && ids.includes(c.screen))?.screen);
  // Where something changed, unless this screen did.
  const at = $derived(ids.includes(chosen) && (changes.some((c) => c.screen === chosen) || !first) ? chosen : (first ?? ids[0] ?? ""));
  let held = $state("");
  const on = $derived(ids.includes(held) ? held : at);
  const here = $derived(changes.filter((c) => c.screen === on && c.what === "layer"));
  const sides = $derived(two ? two.map((p, i) => ({ p, i, part: p.parts[on], src: p.parts[on] ? pictureOf(p, on) : "" })) : []);
  const num = (c: Change) => changes.indexOf(c) + 1;
  const nameOf = (id: string) => (two?.[1].parts[id] ?? two?.[0].parts[id])?.board.name || "Screen 1";
  const count = (k: Change["kind"], word: string) => { const n = changes.filter((c) => c.kind === k).length; return n ? `${n} ${word}` : ""; };
  const told = $derived([count("changed", "changed"), count("added", "added"), count("removed", "taken out")].filter(Boolean).join(", ") || "Nothing changed");
  function frame(p: Project, c: Change) {
    const n = p.parts[on]?.nodes?.find((x) => x.id === c.thing), { width, height } = p.parts[on]?.board ?? { width: 1, height: 1 };
    if (!n) return "";
    const b = boxOf(n), x = Math.max(-4, b.x - 4), y = Math.max(-4, b.y - 4);
    return `left:${(x / width) * 100}%;top:${(y / height) * 100}%;width:${((Math.min(width + 4, b.x + b.width + 4) - x) / width) * 100}%;height:${((Math.min(height + 4, b.y + b.height + 4) - y) / height) * 100}%`;
  }
  async function undo(c: Change) { await history.one(two![0], c); turn++; }
  const set = (k: "a" | "b", id: string) => { playing = false; history.pair = { ...pair, [k]: id }; };

  // ---- both moving ------------------------------------------------------------------
  const players: (TeqliPlayer | undefined)[] = $state([]);
  function play(el: TeqliPlayer, i: number) {
    const { p, part } = sides[i];
    players[i] = el;
    el.load({ ...p.shared, ...part } as Doc).catch(() => {});
    return { destroy() { players[i] = undefined; } };
  }
  /** What is done to one is done to the other, at the same place. */
  let echo = false;
  function both(e: PointerEvent, i: number) {
    const to = players[1 - i], from = players[i];
    if (echo || !to || !from) return;
    const a = from.getBoundingClientRect(), b = to.getBoundingClientRect(), svg = to.shadowRoot?.querySelector("svg");
    echo = true;
    svg?.dispatchEvent(new PointerEvent(e.type === "pointerout" ? "pointerleave" : e.type, { bubbles: e.type !== "pointerout", pointerType: "mouse", pointerId: e.pointerId, button: e.button, buttons: e.buttons, clientX: b.left + ((e.clientX - a.left) / a.width) * b.width, clientY: b.top + ((e.clientY - a.top) / a.height) * b.height }));
    echo = false;
  }
  const r = $derived(sides.map((s) => (s.part ? s.part.board.width / s.part.board.height : 1)));
</script>

<svelte:window onkeydown={(e) => { if (e.key === "Escape" && !editor.menuAt) history.pair = null; }} />

<section class="compare" aria-label="Compare two versions">
  <aside>
    <h2>What changed</h2><p class="sum">{told}</p>
    <ol>
      {#each changes as c (c.id)}
        <li class:hot={hover === c.id} onpointerenter={() => (hover = c.id)} onpointerleave={() => (hover = "")}>
          <button class="it" onclick={() => { if (c.screen) held = c.screen; hover = c.id; }}><i class={c.kind}>{num(c)}</i>
            <span><b>{c.name}</b>{#if ids.length > 1 && c.screen && c.what !== "screen"}<small>{nameOf(c.screen)}</small>{/if}
              {#if c.kind === "added"}<em>New{c.now ? `, ${c.now}` : ""}</em>{:else if c.kind === "removed"}<em>Taken out</em>{:else if c.was || c.now}{#if c.was}<em>Was: {c.was}</em>{/if}<em class="now">{c.was ? "Now: " : ""}{c.now || "nothing"}</em>{:else}<em>{c.short}</em>{/if}</span></button>
          {#if !pair.b}<button class="tiny" aria-label="Bring back the old {c.name}" title={c.kind === "added" ? "Take this out again" : "Bring this back"} onclick={() => undo(c)}><Icon name="undo" /></button>{/if}
        </li>
      {/each}
    </ol>
    {#if changes.length && !pair.b}<p class="hint">The arrow brings back one old thing and leaves the rest.</p>{:else if two && !changes.length}<p class="hint">These two are the same.</p>{/if}
  </aside>

  <div class="top">
    <div class="which"><select aria-label="The first version" value={pair.a} onchange={(e) => set("a", e.currentTarget.value)}>{#each history.list.toReversed() as v (v.id)}<option value={v.id}>{history.label(v)}, {new Date(v.at).toLocaleString([], { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</option>{/each}</select>
      <span>with</span>
      <select aria-label="The second version" value={pair.b} onchange={(e) => set("b", e.currentTarget.value)}><option value="">Now</option>{#each history.list.toReversed() as v (v.id)}<option value={v.id}>{history.label(v)}, {new Date(v.at).toLocaleString([], { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</option>{/each}</select></div>
    <button class="btn done" onclick={() => (history.pair = null)}>Done</button>
  </div>

  <div class="stage">
    {#if two}
      {#if over && !playing}
        <div class="pane" style:--r={r[1]}><div class="sheet one" style:aspect-ratio={r[1]} style:--r={r[1]}>
          {#if sides[1].src}<img src={sides[1].src} alt="{nameOf(on)}, {names[1]}" />{/if}
          {#if sides[0].src}<img class="upper" src={sides[0].src} alt="{nameOf(on)}, {names[0]}" style:clip-path="inset(0 {100 - cutAt}% 0 0)" />{/if}
          <span class="line" style:left="{cutAt}%"><i><Icon name="over" /></i></span>
          <input type="range" min="0" max="100" aria-label="How much of the first version shows" bind:value={cutAt} />
        </div><div class="ends"><b>{names[0]}</b><b>{names[1]}</b></div></div>
      {:else}
        {#each sides as s (s.i)}
          <div class="pane" style:--r={r[s.i]}><h3>{names[s.i]}</h3>
            {#if s.part}
              <div class="sheet" style:aspect-ratio={r[s.i]} style:--r={r[s.i]}>
                {#if playing}{#key `${on} ${turn} ${pair.a} ${pair.b}`}<!-- svelte-ignore a11y_no_static_element_interactions --><teqli-player use:play={s.i} theme={editor.dark ? "dark" : "light"} onpointermove={(e: PointerEvent) => both(e, s.i)} onpointerdown={(e: PointerEvent) => both(e, s.i)} onpointerup={(e: PointerEvent) => both(e, s.i)} onpointerout={(e: PointerEvent) => both(e, s.i)}></teqli-player>{/key}
                {:else}<img src={s.src} alt="{nameOf(on)}, {names[s.i]}" />
                  {#each here as c (c.id)}{@const f = frame(s.p, c)}{#if f}<span class="box {c.kind}" class:hot={hover === c.id} style={f}><i>{num(c)}</i></span>{/if}{/each}{/if}
              </div>
            {:else}<p class="none">{nameOf(on)} isn't in this version.</p>{/if}
          </div>
        {/each}
      {/if}
    {/if}
  </div>

  <div class="foot">
    {#if ids.length > 1}<select aria-label="Screen" value={on} onchange={(e) => (held = e.currentTarget.value)}>{#each ids as id (id)}<option value={id}>{nameOf(id)}</option>{/each}</select>{/if}
    <div class="seg" role="group" aria-label="How to compare"><button aria-pressed={!over && !playing} onclick={() => { over = playing = false; }}><Icon name="column" />{panels.phone ? "Beside" : "Side by side"}</button><button aria-pressed={over && !playing} onclick={() => { over = true; playing = false; }}><Icon name="over" />{panels.phone ? "Over" : "One over the other"}</button></div>
    <button class="btn" class:main={!playing} onclick={() => (playing = !playing)}><Icon name={playing ? "pause" : "play"} />{playing ? "Stop" : panels.phone ? "Play both" : "Play both together"}</button>
  </div>
</section>

<style>
  .compare { position: absolute; inset: 0; z-index: 6; background: var(--stage); display: grid; grid-template: auto minmax(0, 1fr) auto / 19.125rem minmax(0, 1fr); animation: in 0.16s ease-out; }
  @keyframes in { from { opacity: 0; } }
  aside { grid-row: 1 / -1; align-self: start; max-height: calc(100% - 1.75rem); overflow: auto; margin: 0.875rem; padding: 1rem 0.5rem 0.875rem; border-radius: 1.25rem; background: var(--dialog); box-shadow: 0 0 0 1px var(--line), var(--shadow); }
  h2 { font-size: 1.0625rem; margin: 0 0.625rem; } .sum { margin: 2px 0.625rem 0.625rem; color: var(--muted); font-size: 0.8125rem; } aside .hint { margin: 0.625rem; padding-top: 0.625rem; border-top: 1px solid var(--line); }
  ol { list-style: none; margin: 0; padding: 0; } li { display: flex; align-items: flex-start; border-radius: 0.875rem; } li.hot { background: var(--soft); } li .tiny { margin: 0.5rem 0.25rem 0 0; }
  .it { flex: 1; min-width: 0; display: flex; gap: 0.625rem; border: 0; background: none; padding: 0.5625rem 0.25rem 0.5625rem 0.625rem; text-align: left; align-items: flex-start; } .it span { min-width: 0; overflow-wrap: anywhere; } .it em, .it small { display: block; font-style: normal; color: var(--muted); font-size: 0.8125rem; line-height: 1.4; } .it em::first-letter { text-transform: uppercase; } .it .now { color: var(--bright); } .it small { display: inline; margin-left: 0.4375rem; }
  .it i, .box i { flex: none; width: 1.4375rem; height: 1.4375rem; border-radius: 50%; display: grid; place-items: center; font: 700 0.7812rem "Public Sans", system-ui, sans-serif; font-variant-numeric: tabular-nums; background: #ffb454; color: #3a2000; } .added.added.added, .added i { background: #86d9a0; color: #06351a; } .removed.removed.removed, .removed i { background: #ff9db0; color: #4a0718; }
  .top { display: flex; align-items: center; justify-content: center; gap: 0.625rem; padding: 0.875rem; } .which { flex: 0 1 auto; min-width: 0; display: flex; align-items: center; gap: 0.625rem; padding: 0.4375rem; border-radius: 1.125rem; background: var(--dialog); box-shadow: 0 0 0 1px var(--line); color: var(--muted); } .done { margin-left: auto; min-height: 2.875rem; padding: 0 1.5rem; position: absolute; right: 0.875rem; }
  select { border: 0; border-radius: 0.6875rem; min-height: 2.25rem; padding: 0 0.75rem; color: var(--bright); background-color: var(--field) !important; background-position: right 0.625rem center !important; padding-right: 1.875rem !important; box-shadow: inset 0 0 0 1px var(--field-line); width: 11.875rem; min-width: 0; }
  .stage { min-height: 0; min-width: 0; display: flex; justify-content: center; gap: 2.125rem; padding: 0.25rem 1.5rem 0.5rem; }
  .pane { flex: 1 1 0; min-width: 0; max-width: max(15.625rem, calc((100vh - 12.5rem) * var(--r) + 1.25rem)); display: grid; grid-template-rows: auto minmax(0, 1fr); justify-items: center; container-type: size; } h3 { font-size: 0.9375rem; margin: 0 0 0.5rem; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .sheet { position: relative; align-self: start; width: min(100cqw, calc((100cqh - 2.125rem) * var(--r))); box-shadow: var(--shadow); border-radius: 0.375rem; } .sheet img, teqli-player { display: block; width: 100%; height: 100%; border-radius: 0.375rem; }
  .box.box.box { position: absolute; background: none; border-radius: 0.5625rem; box-shadow: 0 0 0 2.5px var(--of); pointer-events: none; --of: #ffb454; } .box.added { --of: #86d9a0; } .box.removed { --of: #ff9db0; } .box.hot { box-shadow: 0 0 0 0.25rem var(--of) !important; } .box i { position: absolute; top: -0.75rem; right: -0.625rem; font-style: normal; }
  .one { user-select: none; } .upper { position: absolute; inset: 0; } .line { position: absolute; top: -0.5rem; bottom: -0.5rem; width: 0.1875rem; margin-left: -1.5px; background: var(--accent); pointer-events: none; } .line i { position: absolute; top: 50%; left: 50%; width: 2.375rem; height: 2.375rem; margin: -1.1875rem; border-radius: 50%; background: var(--accent); color: var(--accent-ink); display: grid; place-items: center; } .line :global(svg) { width: 1.25rem; height: 1.25rem; }
  .one input { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; cursor: ew-resize; touch-action: none; } .one:has(input:focus-visible) .line i { outline: 0.1875rem solid var(--link); outline-offset: 2px; }
  .ends { display: flex; justify-content: space-between; gap: 1.25rem; width: min(100cqw, calc((100cqh - 2.125rem) * var(--r))); padding-top: 0.625rem; } .ends b:last-child { flex: none; max-width: 60%; } .ends b { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .pane:has(.one) { grid-template-rows: minmax(0, 1fr) auto; }
  .none { color: var(--muted); align-self: center; }
  .foot { display: flex; align-items: center; justify-content: center; gap: 0.625rem; padding: 0.5rem 0.875rem 1rem; } .foot .seg { background: var(--dialog); padding: 0.25rem; border-radius: 0.9375rem; } .foot .seg button { height: 2.375rem; padding: 0 1rem; border-radius: 0.6875rem; } .foot .btn { display: inline-flex; align-items: center; gap: 0.5rem; min-height: 2.875rem; padding: 0 1.25rem; } .foot select { min-height: 2.875rem; border-radius: 0.9375rem; width: 10.625rem; background-color: var(--dialog) !important; }
  @media (max-width: 860px) {
    .compare { grid-template: auto minmax(0, 1fr) auto minmax(0, 34%) / minmax(0, 1fr); } aside { grid-row: 4; max-height: none; height: auto; align-self: stretch; margin: 0; border-radius: 1.375rem 1.375rem 0 0; } li .tiny { width: 2.75rem; height: 2.75rem; }
    .top { padding: 0.5rem; gap: 0.375rem; } .done { position: static; padding: 0 1rem; } .which { flex: 1; padding: 0.3125rem; gap: 0.375rem; } select { min-height: 2.75rem; flex: 1; width: 0; } .stage { gap: 1.125rem; padding: 0.25rem 1rem 0.5rem; } .foot { padding: 0.375rem 0.5rem; gap: 0.375rem; } .foot .seg { flex: none; } .foot .seg button { padding: 0 0.625rem; height: 2.5rem; } .foot .btn { padding: 0 0.875rem; } .foot { flex-wrap: wrap; } .foot select { flex: 1 1 100%; } .foot .btn { flex: 1; justify-content: center; } .ends { width: 100%; }
  }
</style>
