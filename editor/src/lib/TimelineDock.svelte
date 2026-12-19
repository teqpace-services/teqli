<script lang="ts">
  import { atRest, EASES, isColour, PROPERTIES, removeKey, removeTimeline, renameTimeline, trackOf } from "./animate";
  import ColorField from "./ColorField.svelte";
  import { instanceOf } from "./compose";
  import { editor } from "./editor.svelte";
  import Icon from "./Icon.svelte";
  import { find, type Property, type TeqNode, type Track } from "./model";
  import NumberField from "./NumberField.svelte";

  let ruler = $state<HTMLDivElement>();
  let picked = $state<{ node: string; property: Property; index: number } | null>(null);
  const line = $derived(editor.line);
  const length = $derived(line?.duration ?? 1);
  const n = $derived(editor.one);
  const mine = $derived(n && instanceOf(editor.doc, n) && !n.component);
  /** The selected layer first, then everything else that moves on this timeline. */
  const rows = $derived.by(() => {
    const moving = (editor.doc.nodes ?? []).filter((x) => x.tracks?.some((t) => t.timeline === editor.timeline) && !instanceOf(editor.doc, x));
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
  <div class="bar">
    {#if line}
      <button class="btn" aria-label={editor.running ? "Pause" : "Play timeline"} onclick={toggle}>{editor.running ? "Pause" : "Play"}</button>
      <span class="time">{editor.time.toFixed(2)} s</span>
      <label class="field"><select aria-label="Timeline" value={editor.timeline} onchange={(e) => { editor.timeline = e.currentTarget.value; editor.time = 0; }}>{#each editor.doc.timelines ?? [] as t (t.id)}<option value={t.id}>{t.id}</option>{/each}</select></label>
      <label class="field name"><span>Name</span><input aria-label="Timeline name" value={line.id} onchange={(e) => rename(e.currentTarget)} /></label>
      <div class="len"><NumberField label="Length s" name="Timeline length in seconds" min={0.1} max={600} step={0.1} value={line.duration} set={(duration) => { change({ duration }); editor.time = Math.min(editor.time, duration); }} /></div>
      <label class="row"><input type="checkbox" checked={line.loop ?? false} onchange={(e) => change({ loop: e.currentTarget.checked || undefined })} /> Repeats</label>
      <label class="row" title="Otherwise a reaction or your app starts it"><input type="checkbox" checked={line.autoplay ?? false} onchange={(e) => change({ autoplay: e.currentTarget.checked || undefined })} /> Plays at the start</label>
      <button class="btn icon" aria-label="Remove this timeline" title="Remove this timeline" onclick={() => { const id = editor.timeline; editor.change((d) => removeTimeline(d, id)); editor.timeline = editor.doc.timelines?.[0]?.id ?? ""; editor.time = 0; picked = null; }}><Icon name="trash" /></button>
    {/if}
    <button class="btn" onclick={() => editor.newTimeline()}>New timeline</button>
    {#if key}
      <span class="edit">
        <b>{label(key.track.property)} at {key.k.t.toFixed(2)} s</b>
        {#if isColour(key.track.property)}<ColorField label="Colour" value={String(key.k.v)} set={(v) => editor.key(picked!.node, key!.track.property, v!)} />
        {:else}<div class="len"><NumberField label="Value" name="Key value" step={key.track.property === "opacity" || key.track.property.startsWith("scale") ? 0.05 : 1} value={key.k.v as number} set={(v) => editor.key(picked!.node, key!.track.property, v)} /></div>{/if}
        <label class="field"><span>Then</span><select aria-label="Motion to the next key" value={typeof key.k.ease === "string" ? key.k.ease : "inOut"} onchange={(e) => { const ease = e.currentTarget.value as "in", { node, property, index } = picked!; editor.change((d) => { trackOf(find(d, node), editor.timeline, property)!.keys[index].ease = ease; }); }}>{#each EASES as [id, name]}<option value={id}>{name}</option>{/each}</select></label>
        <button class="btn" onclick={drop}>Remove key</button>
      </span>
    {/if}
  </div>

  {#if line}
    <div class="sheet">
      <div class="side head">{#if n && !mine}
        <label class="field"><select aria-label="Add a key for" value="" onchange={(e) => { const p = e.currentTarget.value as Property; e.currentTarget.value = ""; editor.key(n.id, p, editor.now(n, p)); }}>
          <option value="" disabled>Add a key for…</option>
          {#each PROPERTIES as [p, name]}<option value={p}>{name}</option>{/each}
        </select></label>{:else}<span class="hint">{mine ? "Change this in its main component" : "Select a layer to animate"}</span>{/if}</div>
      <!-- svelte-ignore a11y_no_static_element_interactions -->
      <div class="lane ruler" onpointerdown={scrub}><div class="inner" bind:this={ruler}>
        {#each ticks as t}<span class="tick" style:left={pct(t)}>{t}</span>{/each}
      </div></div>
      {#each rows as r (r.n.id)}
        <button class="side layer" class:on={r.n === n} onclick={() => editor.select([r.n.id])}>{r.n.name ?? r.n.id}</button>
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
              <button class="key" class:on={picked?.node === r.n.id && picked.property === t.property && picked.index === i} aria-label="{label(t.property)} key at {k.t} seconds" style:left={pct(k.t)}
                style:background={isColour(t.property) ? String(k.v) : undefined} onpointerdown={(e) => dragKey(e, r.n, t, i)}
                onkeydown={(e) => { if (e.key === "Delete" || e.key === "Backspace") { e.stopPropagation(); picked = { node: r.n.id, property: t.property, index: i }; drop(); } }}></button>
            {/each}
          </div></div>
        {/each}
      {/each}
      <div class="head-line" style:--at={editor.time / length}></div>
    </div>
    {#if !rows.some((r) => r.tracks.length)}<p class="hint empty">Move the playhead, then drag or turn a layer on the canvas. Each change is remembered as a key at that moment.</p>{/if}
  {:else}
    <p class="hint empty">A timeline moves layers from key to key. Personality and reactions carry on at the same time.</p>
  {/if}
</div>

<style>
  .dock { height: 100%; display: flex; flex-direction: column; background: var(--panel); border-top: 1px solid var(--line); }
  .bar { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; padding: 8px 12px; border-bottom: 1px solid var(--line); }
  .time { font-variant-numeric: tabular-nums; min-width: 52px; }
  .name input { width: 90px; }
  .len { width: 118px; }
  .row { gap: 5px; white-space: nowrap; margin: 0; }
  .edit { display: flex; align-items: center; gap: 8px; margin-left: auto; }
  .edit b { font-weight: 600; white-space: nowrap; }
  .sheet { position: relative; overflow: auto; display: grid; grid-template-columns: 210px minmax(0, 1fr); align-content: start; flex: 1; }
  .side { height: 30px; display: flex; align-items: center; gap: 8px; padding: 0 12px; border: 0; border-right: 1px solid var(--line); background: var(--panel); text-align: left; min-width: 0; }
  .head { position: sticky; top: 0; z-index: 3; height: 34px; }
  .head .field { flex: 1; min-height: 26px; }
  .layer { font-weight: 600; }
  .layer.on { color: var(--focus); }
  .prop { padding-left: 24px; justify-content: space-between; color: var(--muted); }
  .prop input { width: 64px; border: 0; border-radius: 4px; background: var(--field); padding: 3px 6px; text-align: right; }
  .lane { position: relative; height: 30px; border-bottom: 1px solid var(--field); padding: 0 14px; }
  .inner { position: relative; height: 100%; }
  .ruler { position: sticky; top: 0; z-index: 2; height: 34px; background: var(--panel); border-bottom-color: var(--line); cursor: ew-resize; touch-action: none; }
  .tick { position: absolute; bottom: 5px; transform: translateX(-50%); color: var(--muted); font-size: 11px; font-variant-numeric: tabular-nums; pointer-events: none; }
  .key { position: absolute; top: 9px; width: 12px; height: 12px; margin-left: -6px; padding: 0; border: 1.5px solid #fff; border-radius: 2px; background: var(--navy); transform: rotate(45deg); cursor: ew-resize; touch-action: none; box-shadow: 0 0 0 1px var(--muted); }
  .key.on { box-shadow: 0 0 0 2px var(--focus); }
  .run { position: absolute; top: 14px; height: 2px; background: var(--line); }
  .head-line { position: absolute; top: 0; bottom: 0; min-height: 100%; left: calc(224px + (100% - 238px) * var(--at)); width: 2px; margin-left: -1px; background: var(--red); pointer-events: none; z-index: 2; }
  .empty { padding: 12px; }
</style>
