<script lang="ts">
  import { atRest, EASES, isColour, PROPERTIES, removeKey, removeTimeline, renameTimeline, trackOf } from "./animate";
  import ColorField from "./ColorField.svelte";
  import { instanceOf } from "./compose";
  import { editor } from "./editor.svelte";
  import Icon from "./Icon.svelte";
  import { find, type Property, type TeqNode, type Track } from "./model";
  import NumberField from "./NumberField.svelte";
  import { panels } from "./panels.svelte";
  import Thumb from "./Thumb.svelte";

  let ruler = $state<HTMLDivElement>();
  let picked = $state<{ node: string; property: Property; index: number } | null>(null);
  const line = $derived(editor.line);
  const length = $derived(line?.duration ?? 1);
  const n = $derived(editor.one);
  const mine = $derived(n && instanceOf(editor.doc, n) && !n.component);
  /** The selected layer first, then everything else that moves on this timeline. */
  const rows = $derived.by(() => {
    const moving = (editor.doc.nodes ?? []).filter((x) => !x.part && x.tracks?.some((t) => t.timeline === editor.timeline) && !instanceOf(editor.doc, x));
    return [...(n ? [n] : []), ...moving.filter((x) => x !== n)].map((x) => ({ n: x, tracks: (x.tracks ?? []).filter((t) => t.timeline === editor.timeline) }));
  });
  const key = $derived.by(() => {
    const t = picked && trackOf(find(editor.doc, picked.node), editor.timeline, picked.property);
    return t ? { track: t, k: t.keys[picked!.index] } : null;
  });
  const label = (p: Property) => PROPERTIES.find(([id]) => id === p)![1];
  const pct = (t: number) => `${(t / length) * 100}%`;
  const ticks = $derived.by(() => {
    const step = [0.1, 0.25, 0.5, 1, 2, 5, 10].find((s) => length / s <= 12) ?? 30;
    return Array.from({ length: Math.floor(length / step + 1e-6) + 1 }, (_, i) => +(i * step).toFixed(2));
  });

  const timeAt = (e: PointerEvent) => {
    const r = ruler!.getBoundingClientRect();
    return Math.min(length, Math.max(0, ((e.clientX - r.left) / r.width) * length));
  };
  const snapped = (t: number) => +(Math.round(t * 40) / 40).toFixed(3);

  function scrub(e: PointerEvent) {
    const el = e.currentTarget as HTMLElement;
    el.setPointerCapture(e.pointerId);
    editor.running = false;
    editor.time = snapped(timeAt(e));
    el.onpointermove = (m) => (editor.time = snapped(timeAt(m)));
    el.onpointerup = el.onpointercancel = () => (el.onpointermove = null);
  }

  function dragKey(e: PointerEvent, node: TeqNode, track: Track, index: number) {
    e.stopPropagation();
    const el = e.currentTarget as HTMLElement, x0 = e.clientX;
    el.setPointerCapture(e.pointerId);
    picked = { node: node.id, property: track.property, index };
    editor.running = false;
    editor.time = track.keys[index].t;
    const end = editor.gesture();
    const own = () => trackOf(find(editor.doc, node.id), editor.timeline, track.property)!;
    const k = own().keys[index];
    el.onpointermove = (m) => {
      if (Math.abs(m.clientX - x0) < 3) return;
      // A key can't pass the ones beside it.
      const keys = own().keys, i = keys.indexOf(k), lo = keys[i - 1] ? keys[i - 1].t + 0.025 : 0, hi = keys[i + 1] ? keys[i + 1].t - 0.025 : length;
      k.t = +Math.min(hi, Math.max(lo, snapped(timeAt(m)))).toFixed(3);
      editor.time = k.t;
    };
    el.onpointerup = el.onpointercancel = () => { el.onpointermove = null; el.onpointerup = null; end(); };
  }
  function drop() {
    if (!key || !picked) return;
    const { node, index } = picked, track = key.track;
    picked = null;
    editor.change((d) => removeKey(d, node, track, index));
  }

  let last = 0;
  $effect(() => {
    if (!editor.running) return;
    last = 0;
    let id = requestAnimationFrame(function tick(now) {
      const t = editor.time + (last ? (now - last) / 1000 : 0);
      last = now;
      if (t >= length) {
        if (!editor.line?.loop) { editor.time = length; editor.running = false; return; }
        editor.time = length ? t % length : 0;
      } else editor.time = t;
      id = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(id);
  });
  export function toggle() {
    if (!line) return;
    if (!editor.running && editor.time >= length - 0.001) editor.time = 0;
    editor.running = !editor.running;
  }
  const change = (patch: object) => editor.change((d) => Object.assign(d.timelines!.find((t) => t.id === editor.timeline)!, patch), "timeline");
  function rename(el: HTMLInputElement) {
    const to = el.value.trim(), from = editor.timeline;
    if (to === from) return;
    let ok = false;
    editor.change((d) => { ok = renameTimeline(d, from, to); });
    if (ok) editor.timeline = to; else el.value = from;
  }
</script>

<div class="dock">
  <div class="bar" data-grab>
    {#if line}
      <button class="go" aria-label={editor.running ? "Pause" : "Play timeline"} title={editor.running ? "Pause" : "Play this movement"} onclick={toggle}><Icon name={editor.running ? "pause" : "play"} /></button>
      <input class="title" aria-label="Timeline name" value={line.id} onchange={(e) => rename(e.currentTarget)} />
      {#if editor.lines.length > 1}<span class="other"><Icon name="caret" /><select aria-label="Another movement" value={editor.timeline} onchange={(e) => { editor.timeline = e.currentTarget.value; editor.time = 0; }}>{#each editor.lines as t (t.id)}<option value={t.id}>{t.id}</option>{/each}</select></span>{/if}
      <select class="pill" aria-label="When it plays" value={line.autoplay ? "start" : ""} onchange={(e) => change({ autoplay: e.currentTarget.value ? true : undefined })}><option value="start">When the design starts</option><option value="">When something starts it</option></select>
      <select class="pill" aria-label="How often" value={line.loop ? "loop" : ""} onchange={(e) => change({ loop: e.currentTarget.value ? true : undefined })}><option value="">Once</option><option value="loop">Again and again</option></select>
      <div class="len"><NumberField label="Lasts" name="Timeline length in seconds" min={0.1} max={600} step={0.1} value={line.duration} set={(duration) => { change({ duration }); editor.time = Math.min(editor.time, duration); }} /></div>
    {/if}
    <button class="btn new" onclick={() => editor.newTimeline()}><Icon name="plus" />New movement</button>
    {#if line}<button class="tiny" aria-label="Remove this timeline" title="Remove this movement" onclick={() => { const id = editor.timeline; editor.change((d) => removeTimeline(d, id)); editor.timeline = editor.lines[0]?.id ?? ""; editor.time = 0; picked = null; }}><Icon name="trash" /></button>{/if}
    <button class="tiny" aria-label="Fold the timeline away" title="Fold this panel away" onclick={() => panels.fold("time")}><Icon name="minus" /></button>
  </div>
  {#if key}<div class="edit">
        <b>{label(key.track.property)} at {key.k.t.toFixed(2)} s</b>
        {#if isColour(key.track.property)}<ColorField label="Colour" value={String(key.k.v)} set={(v) => editor.key(picked!.node, key!.track.property, v!)} />
        {:else}<div class="len"><NumberField label="Value" name="Key value" step={key.track.property === "opacity" || key.track.property.startsWith("scale") ? 0.05 : 1} value={key.k.v as number} set={(v) => editor.key(picked!.node, key!.track.property, v)} /></div>{/if}
        <label class="field"><span>Then</span><select aria-label="Motion to the next key" value={typeof key.k.ease === "string" ? key.k.ease : "inOut"} onchange={(e) => { const ease = e.currentTarget.value as "in", { node, property, index } = picked!; editor.change((d) => { trackOf(find(d, node), editor.timeline, property)!.keys[index].ease = ease; }); }}>{#each EASES as [id, name]}<option value={id}>{name}</option>{/each}</select></label>
        <button class="btn" onclick={drop}>Remove this moment</button>
  </div>{/if}

  {#if line}
    <div class="sheet">
      <div class="side head">{#if n && !mine}
        <label class="field"><select aria-label="Add a key for" value="" onchange={(e) => { const p = e.currentTarget.value as Property; e.currentTarget.value = ""; editor.key(n.id, p, editor.now(n, p)); }}>
          <option value="" disabled>Make something change…</option>
          {#each PROPERTIES as [p, name]}<option value={p}>{name}</option>{/each}
        </select></label>{:else}<span class="hint">{mine ? "Change this in its main component" : "Pick a layer to move it"}</span>{/if}</div>
      <!-- svelte-ignore a11y_no_static_element_interactions -->
      <div class="lane ruler" onpointerdown={scrub}><div class="inner" bind:this={ruler}>
        {#each ticks as t}<span class="tick" style:left={pct(t)}>{t}</span>{/each}
      </div></div>
      {#each rows as r (r.n.id)}
        <button class="side layer" class:on={r.n === n} onclick={() => editor.select([r.n.id])}><Thumb doc={editor.doc} node={r.n} size={18} /><span>{r.n.name ?? r.n.id}</span></button>
        <div class="lane"></div>
        {#each r.tracks as t (t.property)}
          <div class="side prop">
            <span>{label(t.property)}</span>
            {#if !isColour(t.property)}<input type="number" aria-label="{label(t.property)} now" step={t.property === "opacity" || t.property.startsWith("scale") ? 0.05 : 1} value={Math.round((editor.now(r.n, t.property) as number) * 100) / 100}
              onchange={(e) => editor.key(r.n.id, t.property, Number.isFinite(e.currentTarget.valueAsNumber) ? e.currentTarget.valueAsNumber : (atRest(r.n, t.property) as number))} />{/if}
          </div>
          <div class="lane"><div class="inner">
            {#each t.keys as k, i}
              {#if t.keys[i + 1] && t.keys[i + 1].v !== k.v}<i class="run" style:left={pct(k.t)} style:width="{((t.keys[i + 1].t - k.t) / length) * 100}%"></i>{/if}
              <button class="key" class:on={picked?.node === r.n.id && picked.property === t.property && picked.index === i} aria-label="{label(t.property)} at {k.t} seconds" style:left={pct(k.t)}
                style:background={isColour(t.property) ? String(k.v) : undefined} onpointerdown={(e) => dragKey(e, r.n, t, i)}
                onkeydown={(e) => { if (e.key === "Delete" || e.key === "Backspace") { e.stopPropagation(); picked = { node: r.n.id, property: t.property, index: i }; drop(); } }}></button>
            {/each}
          </div></div>
        {/each}
      {/each}
      <div class="head-line" style:--at={editor.time / length}><b class="time">{editor.time.toFixed(2)} s</b></div>
    </div>
    {#if !rows.some((r) => r.tracks.length)}<p class="hint empty">Drag the coral line to a moment, then move or turn something on the canvas. That moment remembers it.</p>{/if}
  {:else}
    <p class="hint empty start">A movement takes things from one moment to the next. The life they have carries on at the same time.</p>
  {/if}
</div>

<style>
  .dock { height: 100%; display: flex; flex-direction: column; position: absolute; inset: 0; border-radius: 1.25rem; overflow: hidden; }
  .bar { flex: none; display: flex; align-items: center; gap: 0.5rem; padding: 0.5625rem 0.625rem 0.5rem 0.75rem; white-space: nowrap; overflow: hidden; }
  .go { border: 0; width: 2.125rem; height: 2.125rem; padding: 0; border-radius: 50%; background: var(--accent); color: var(--accent-ink); display: grid; place-items: center; flex: none; }
  .go :global(svg) { width: 1.125rem; height: 1.125rem; }
  .title { font: 700 1.0625rem/1.2 var(--head); border: 0; background: none; border-radius: 0.5rem; padding: 0.1875rem 0.4375rem; color: var(--bright); field-sizing: content; min-width: 2.5rem; max-width: 10.625rem; }
  .title:hover { background: var(--soft); }
  .other { position: relative; width: 1.5rem; height: 1.75rem; margin-left: -0.5rem; display: grid; place-items: center; border-radius: 0.5rem; color: var(--muted); }
  .other:hover { background: var(--soft); } .other :global(svg) { width: 0.9375rem; height: 0.9375rem; } .other select { position: absolute; inset: 0; opacity: 0; width: 100%; }
  .pill { border: 0; border-radius: 6.1875rem; background-color: var(--soft) !important; color: var(--bright); font-weight: 600; font-size: 0.8125rem; min-height: 1.875rem; padding: 0.1875rem 1.6875rem 0.1875rem 0.8125rem !important; background-position: right 0.5rem center !important; field-sizing: content; }
  .len { width: 7rem; flex: none; }
  .new { margin-left: auto; display: inline-flex; align-items: center; gap: 0.375rem; min-height: 2rem; padding: 0.1875rem 0.875rem 0.1875rem 0.625rem; font-size: 0.8125rem; }
  .new :global(svg) { width: 0.9375rem; height: 0.9375rem; }
  .edit { flex: none; display: flex; align-items: center; gap: 0.5rem; padding: 0 0.75rem 0.5rem 1rem; }
  .edit b { font-weight: 600; white-space: nowrap; margin-right: auto; }
  .sheet { position: relative; overflow: auto; display: grid; grid-template-columns: 13.125rem minmax(0, 1fr); align-content: start; flex: 1; }
  .side { height: 1.875rem; display: flex; align-items: center; gap: 0.5rem; padding: 0 0.75rem; border: 0; background: var(--dialog); text-align: left; min-width: 0; }
  .head { position: sticky; top: 0; z-index: 3; height: 2.125rem; }
  .head .field { flex: 1; min-height: 1.625rem; }
  .layer { font-weight: 600; padding-top: 0.25rem; }
  .layer span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .time { position: sticky; top: 0.25rem; display: block; width: max-content; transform: translateX(-50%); margin-left: 1px; background: var(--accent); color: var(--accent-ink); border-radius: 0.5rem; padding: 2px 0.5rem; font-size: 0.75rem; font-weight: 700; font-variant-numeric: tabular-nums; }
  .layer.on { color: var(--link); }
  .prop { padding-left: 2.375rem; justify-content: space-between; color: var(--muted); }
  .prop input { width: 4rem; border: 0; border-radius: 0.4375rem; background: var(--field); box-shadow: inset 0 0 0 1px var(--field-line); padding: 0.1875rem 0.375rem; text-align: right; }
  .lane { position: relative; height: 1.875rem; padding: 0 0.875rem; }
  .inner { position: relative; height: 100%; }
  .ruler { position: sticky; top: 0; z-index: 2; height: 2.125rem; background: var(--dialog); border-bottom-color: var(--line); cursor: ew-resize; touch-action: none; }
  .tick { position: absolute; bottom: 0.3125rem; transform: translateX(-50%); color: var(--muted); font-size: 0.6875rem; font-variant-numeric: tabular-nums; pointer-events: none; }
  .key { position: absolute; top: 0.5625rem; width: 0.75rem; height: 0.75rem; margin-left: -0.375rem; padding: 0; border: 0; border-radius: 0.1875rem; background: var(--link); transform: rotate(45deg); cursor: ew-resize; touch-action: none; }
  .key.on { background: var(--accent); box-shadow: 0 0 0 0.25rem var(--glow); }
  .run { position: absolute; top: 0.5625rem; height: 0.75rem; border-radius: 0.375rem; background: var(--softer); }
  .head-line { position: absolute; top: 0; bottom: 0; min-height: 100%; left: calc(14rem + (100% - 14.875rem) * var(--at)); width: 2px; margin-left: -1px; background: var(--accent); box-shadow: 0 0 0.625rem var(--glow-strong); pointer-events: none; z-index: 2; }
  .empty { padding: 0.75rem; }
  .start { margin: auto; padding: 0 1.5rem 2.5rem; max-width: 46ch; text-align: center; font-size: 0.9375rem; line-height: 1.5; }
</style>
