<script lang="ts">
  import { eased, trackOf } from "./animate";
  import { editor } from "./editor.svelte";
  import { type Ease, find, type Property, type TeqNode } from "./model";
  import NumberField from "./NumberField.svelte";
  import Section from "./Section.svelte";

  /** What a layer is like at the playhead, and how it gets to the next moment. */
  const { n }: { n: TeqNode } = $props();
  const now = (p: Property) => editor.now(n, p) as number;
  const set = (p: Property, v: number) => editor.key(n.id, p, v);
  const tracks = $derived((n.tracks ?? []).filter((t) => t.timeline === editor.timeline));
  /** For each thing that changes, the key the playhead has passed, when another follows. */
  const legs = $derived(tracks.flatMap((t) => { const i = t.keys.findLastIndex((k) => k.t <= editor.time + 0.004), at = i === t.keys.length - 1 && i > 0 ? i - 1 : i; return t.keys[at] && t.keys[at + 1] ? [{ property: t.property, at, ease: t.keys[at].ease }] : []; }));
  const WAYS: [string, Ease, Ease[]][] = [["Even", "linear", ["linear"]], ["Soft", "inOut", ["inOut", "in", "out"]], ["Springy", "back", ["back"]], ["Jump", "hold", ["hold"]]];
  const way = $derived(legs.length ? (legs[0].ease ?? "inOut") : "inOut");
  const curve = $derived(Array.from({ length: 41 }, (_, i) => `${i ? "L" : "M"}${10 + i * 5.5} ${(70 - eased(way, i / 40) * 46).toFixed(1)}`).join(""));
  const use = (ease: Ease) => editor.change((d) => { for (const l of legs) trackOf(find(d, n.id), editor.timeline, l.property)!.keys[l.at].ease = ease; });
</script>

<Section title="At {editor.time.toFixed(2)} seconds" id="moment">
  <div class="grid2">
    <NumberField label="Size" name="Size now, percent" min={0} value={Math.round(now("scale") * 100)} usual={100} set={(v) => set("scale", v / 100)} />
    <NumberField label="Turn" name="Turn now" value={now("rotation")} usual={0} set={(v) => set("rotation", v)} />
    <NumberField label="Across" name="Across now" value={now("x")} usual={0} set={(v) => set("x", v)} />
    <NumberField label="Down" name="Down now" value={now("y")} usual={0} set={(v) => set("y", v)} />
  </div>
  <label class="row gap"><span>Opacity</span><input type="range" min="0" max="1" step="0.01" aria-label="Opacity now" value={now("opacity")} oninput={(e) => set("opacity", +e.currentTarget.value)} /><b>{Math.round(now("opacity") * 100)}%</b></label>
  <p class="hint">Move it on the canvas and this moment remembers it.</p>
</Section>
{#if legs.length}
  <Section title="How it gets here" id="ways">
    <div class="seg" role="group" aria-label="How it gets here">{#each WAYS as [name, ease, like]}<button aria-pressed={like.some((e) => e === way)} onclick={() => use(ease)}>{name}</button>{/each}</div>
    <svg viewBox="0 0 240 84" aria-hidden="true"><path class="edge" d="M10 24H230M10 70H230" /><path d={curve} /></svg>
  </Section>
{/if}

<style>
  .gap { margin-top: 0.5rem; }
  .gap span { width: 4.5rem; flex: none; }
  b { width: 2.625rem; text-align: right; font-weight: 500; font-variant-numeric: tabular-nums; }
  svg { display: block; width: 100%; margin-top: 0.5rem; background: var(--field); border-radius: 0.875rem; }
  path { fill: none; stroke: var(--accent); stroke-width: 2.4; stroke-linecap: round; stroke-linejoin: round; }
  .edge { stroke: var(--field-line); stroke-width: 1; stroke-dasharray: 3 4; }
</style>
