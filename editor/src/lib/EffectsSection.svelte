<script lang="ts">
  import { BLENDS } from "../../../bindings/web/player.js";
  import ColorField from "./ColorField.svelte";
  import { editor } from "./editor.svelte";
  import type { Adjust, Look } from "./model";
  import NumberField from "./NumberField.svelte";
  import { LOOKS } from "./looks";

  let { look, colours = false }: { look: Look; colours?: boolean } = $props();
  const set = (patch: Partial<Look>) => editor.set(patch);
  const shadow = (patch: Partial<NonNullable<Look["shadow"]>>) => set({ shadow: { ...look.shadow!, ...patch } });
  function adjust(patch: Partial<Adjust>) {
    const next = Object.fromEntries(Object.entries({ ...look.adjust, ...patch }).filter(([, v]) => v !== 0 && v !== undefined)) as Adjust;
    set({ adjust: Object.keys(next).length ? next : undefined });
  }
  const SLIDERS: [Exclude<keyof Adjust, "duotone">, string, number][] = [
    ["exposure", "Exposure", 1], ["brightness", "Brightness", 1], ["contrast", "Contrast", 1],
    ["warmth", "Warmth", 1], ["saturation", "Saturation", 1], ["hue", "Hue", 180],
  ];
  let open = $state(false);
</script>

<section class="section">
  <h2>Effects</h2>
  {#if look.shadow}
    <ColorField label="Shadow" optional value={look.shadow.color} set={(c) => (c ? shadow({ color: c }) : set({ shadow: undefined }))} />
    <div class="grid3">
      <NumberField label="X" name="Shadow across" value={look.shadow.x} set={(x) => shadow({ x })} />
      <NumberField label="Y" name="Shadow down" value={look.shadow.y} set={(y) => shadow({ y })} />
      <NumberField label="Soft" name="Shadow softness" min={0} max={200} value={look.shadow.blur} set={(blur) => shadow({ blur })} />
    </div>
  {:else}
    <div class="row"><span class="name">Shadow</span><button class="btn" onclick={() => set({ shadow: { x: 0, y: 6, blur: 8, color: "#01152959" } })}>Add shadow</button></div>
  {/if}
  <label class="row"><span class="name">Blur</span><input type="range" min="0" max="40" step="0.5" aria-label="Blur" value={look.blur ?? 0} oninput={(e) => set({ blur: +e.currentTarget.value || undefined })} /><span class="num">{look.blur ?? 0}</span></label>
  <label class="row"><span class="name">Mix</span><span class="field wide"><select aria-label="Blend mode" value={look.blend ?? "normal"} onchange={(e) => set({ blend: e.currentTarget.value === "normal" ? undefined : e.currentTarget.value })}>
    {#each BLENDS as b}<option value={b}>{b[0].toUpperCase() + b.slice(1).replace("-", " ")}</option>{/each}
  </select></span></label>
  {#if colours}
    <button class="more" aria-expanded={open || !!look.adjust} onclick={() => (open = !open)}>Picture colours</button>
    {#if open || look.adjust}
      <div class="looks">{#each LOOKS as [name, a]}<button class="btn" onclick={() => set({ adjust: a ? { ...a } : undefined })}>{name}</button>{/each}</div>
      {#each SLIDERS as [key, name, far]}
        <label class="row"><span class="name">{name}</span><input type="range" min={-far} max={far} step={far / 100} aria-label={name} value={look.adjust?.[key] ?? 0}
          oninput={(e) => adjust({ [key]: +e.currentTarget.value })} ondblclick={() => adjust({ [key]: 0 })} /><span class="num">{Math.round(((look.adjust?.[key] ?? 0) / far) * (far > 1 ? far : 100))}</span></label>
      {/each}
      {#if look.adjust?.duotone}
        {@const [dark, light] = look.adjust.duotone}
        <ColorField label="Darks" value={dark} set={(c) => adjust({ duotone: [c!, light] })} />
        <ColorField label="Lights" value={light} set={(c) => adjust({ duotone: [dark, c!] })} />
        <button class="btn gap" onclick={() => adjust({ duotone: undefined })}>Remove the two colours</button>
      {:else}<button class="btn gap" onclick={() => adjust({ duotone: ["#011B33", "#F6E7CF"] })}>Two colours only</button>{/if}
    {/if}
  {/if}
</section>

<style>
  .name { width: 74px; flex: none; }
  .num { width: 34px; text-align: right; font-variant-numeric: tabular-nums; }
  .wide { flex: 1; }
  .gap { margin-top: 8px; }
  .grid3 { display: grid; grid-template-columns: 1fr 1fr 1.2fr; gap: 8px; margin: 8px 0; }
  .looks { display: flex; flex-wrap: wrap; gap: 4px; margin-bottom: 10px; }
  .more { border: 0; background: none; padding: 10px 0 6px; font-weight: 600; color: var(--focus); }
</style>
