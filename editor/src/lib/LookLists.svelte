<script lang="ts">
  import { editor } from "./editor.svelte";
  import ColorField from "./ColorField.svelte";
  import type { Fill, Gradient, Look, MoreShadow, Outline } from "./model";
  import NumberField from "./NumberField.svelte";

  /** What lies on top of the first fill, outline or shadow. The last fill and outline is in front, and so is the first shadow. */
  let { look, of }: { look: Look; of: "fills" | "strokes" | "shadows" } = $props();
  const put = (list: unknown[]) => editor.set({ [of]: list.length ? list : undefined });
  const all = $derived((look[of] ?? []) as (Fill & Outline & MoreShadow)[]);
  const patch = (i: number, p: object) => put(all.map((x, j) => (i === j ? Object.fromEntries(Object.entries({ ...x, ...p }).filter(([, v]) => v !== undefined)) : x)));
  const drop = (i: number) => put(all.filter((_, j) => j !== i));
  const ramp = (i: number, g: Gradient, p: Partial<Gradient>) => patch(i, { gradient: { ...g, ...p } });
  const ends = (g: Gradient, i: number, color: string) => g.stops.map((s, j) => (i === j ? { ...s, color } : s));
  const NAMES = { fills: "Fill", strokes: "Outline", shadows: "Shadow" };
</script>

{#each all as x, i}
  {@const name = `${NAMES[of]} ${i + 2}`}
  <div class="one" role="group" aria-label={name}>
    {#if x.gradient}{@const g = x.gradient}
      <ColorField label="{name}, from" bare optional value={g.stops[0].color} set={(c) => (c ? ramp(i, g, { stops: ends(g, 0, c) }) : drop(i))} />
      <ColorField label="{name}, to" bare value={g.stops.at(-1)!.color} set={(c) => ramp(i, g, { stops: ends(g, g.stops.length - 1, c!) })} />
    {:else}<ColorField label={name} bare optional value={x.color ?? "#000000"} set={(color) => (color ? patch(i, { color }) : drop(i))} />{/if}
    {#if of === "fills"}
      <div class="grid2">
        <label class="field"><select aria-label="{name} is" value={x.gradient?.type ?? ""} onchange={(e) => { const type = e.currentTarget.value as Gradient["type"] | "";
          const c = x.color ?? x.gradient?.stops[0].color ?? "#011B33"; patch(i, type ? { color: undefined, gradient: { ...(x.gradient ?? { angle: 90, stops: [{ at: 0, color: c }, { at: 1, color: `${c.slice(0, 7)}00` }] }), type } } : { gradient: undefined, color: c }); }}>
          <option value="">Plain</option><option value="linear">Linear</option><option value="radial">Radial</option><option value="angular">Angular</option></select></label>
        {#if x.gradient && x.gradient.type !== "radial"}<NumberField label="Angle" name="{name} angle" value={x.gradient.angle ?? 0} set={(angle) => ramp(i, x.gradient!, { angle })} />{/if}
        <NumberField label="Seen" name="{name}, percent seen" min={0} max={100} usual={100} value={(x.opacity ?? 1) * 100} set={(v) => patch(i, { opacity: v >= 100 ? undefined : v / 100 })} />
      </div>
    {:else if of === "strokes"}
      <div class="grid2">
        <NumberField label="Width" name="{name} width" min={0} value={x.width} set={(width) => patch(i, { width })} />
        <label class="field"><select aria-label="{name} is drawn" value={x.align ?? ""} onchange={(e) => patch(i, { align: e.currentTarget.value || undefined })}><option value="">On the edge</option><option value="inside">Inside</option><option value="outside">Outside</option></select></label>
      </div>
    {:else}
      <div class="grid2">
        <NumberField label="X" name="{name} across" value={x.x} set={(v) => patch(i, { x: v })} />
        <NumberField label="Y" name="{name} down" value={x.y} set={(y) => patch(i, { y })} />
        <NumberField label="Soft" name="{name} softness" min={0} max={200} value={x.blur} set={(blur) => patch(i, { blur })} />
        <NumberField label="Grow" name="{name} grows by" min={x.inner ? 0 : -200} max={200} usual={0} value={x.spread ?? 0} set={(spread) => patch(i, { spread: spread || undefined })} />
      </div>
      <label class="row check"><input type="checkbox" checked={x.inner ?? false} onchange={(e) => patch(i, { inner: e.currentTarget.checked || undefined, ...((x.spread ?? 0) < 0 && { spread: undefined }) })} /> Inside the shape</label>
    {/if}
  </div>
{/each}

<style>
  .one { display: grid; gap: 0.5rem; margin-top: 0.625rem; padding-top: 0.625rem; border-top: 1px solid var(--line); }
</style>
