<script lang="ts">
  import { editor } from "./editor.svelte";
  import type { Condition, Mood } from "./model";

  interface Props { value: Condition; label: string; press?: boolean; moods?: Mood[]; set: (c: Condition) => void }
  let { value, label, press = false, moods = [], set }: Props = $props();

  // Each choice is the condition itself as JSON. State and number choices then
  // have a field for the part that can't be listed.
  const choices = $derived.by(() => {
    const list: [string, Condition][] = [];
    if (press) list.push(["it's pressed", { press: true }]);
    list.push(["the pointer is over it", { hover: true }], ["the pointer is away", { hover: false }]);
    for (const i of editor.doc.inputs ?? []) {
      if (i.type === "number") list.push([`${i.id} equals…`, { input: i.id, is: 0 }]);
      else if (i.type === "trigger") list.push([`${i.id} fires`, { input: i.id, is: true }]);
      else list.push([`${i.id} is on`, { input: i.id, is: true }], [`${i.id} is off`, { input: i.id, is: false }]);
    }
    for (const mood of moods) list.push([`it gets ${mood}`, { mood }]);
    list.push(["its state is…", { state: "" }]);
    return list;
  });
  const key = (c: Condition) =>
    JSON.stringify("state" in c ? { state: "" } : "input" in c && typeof c.is === "number" ? { input: c.input, is: 0 } : c);
  const known = $derived(choices.some(([, c]) => key(c) === key(value)));
</script>

<div class="row">
  <label class="field"><span>{label}</span>
    <select aria-label={label} value={key(value)} onchange={(e) => set(JSON.parse(e.currentTarget.value))}>
      {#each choices as [text, c]}<option value={key(c)}>{text}</option>{/each}
      {#if !known}<option value={key(value)}>{key(value)}</option>{/if}
    </select>
  </label>
  {#if "state" in value}
    <label class="field part"><input aria-label="State name" placeholder="name" value={value.state} onchange={(e) => set({ state: e.currentTarget.value.trim() })} /></label>
  {:else if "input" in value && typeof value.is === "number"}
    {@const input = value.input}
    <label class="field part"><input type="number" aria-label="Value" value={value.is} onchange={(e) => set({ input, is: e.currentTarget.valueAsNumber || 0 })} /></label>
  {/if}
</div>

<style>
  .field { flex: 1; }
  .part { flex: 0 0 84px; }
</style>
