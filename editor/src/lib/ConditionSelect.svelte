<script lang="ts">
  import { editor } from "./editor.svelte";
  import { inputName, offered } from "./element-kit";
  import type { Condition, Mood } from "./model";

  interface Props { value: Condition; label: string; press?: boolean; moods?: Mood[]; set: (c: Condition) => void }
  let { value, label, press = false, moods = [], set }: Props = $props();

  // Each choice is the condition itself as JSON. State and number choices then
  // have a field for the part that can't be listed.
  const choices = $derived.by(() => {
    const list: [string, Condition][] = [];
    if (press) list.push(["pressed", { press: true }], ["swiped left", { swipe: "left" }], ["swiped right", { swipe: "right" }], ["swiped up", { swipe: "up" }], ["swiped down", { swipe: "down" }]);
    list.push(["pointed at", { hover: true }], ["the pointer is away", { hover: false }]);
    for (const i of offered(editor.doc)) {
      const name = inputName(editor.doc, i.id);
      if (i.type === "number") list.push([`${name} is`, { input: i.id, is: 0 }]);
      else if (i.type === "trigger") list.push([`the app says ${name}`, { input: i.id, is: true }]);
      else list.push([`${name} is on`, { input: i.id, is: true }], [`${name} is off`, { input: i.id, is: false }]);
    }
    for (const f of editor.doc.nodes ?? []) if (f.field && !f.part) for (const [k, text] of [["focused", "is being typed in"], ["filled", "has something in it"], ["wrong", "is filled in wrong"], ...(f.field.kind === "password" ? [["shown", "shows what was typed"]] : [])]) list.push([`${f.field.label || f.name || "The field"} ${text}`, { input: `${f.id}.${k}`, is: true }]);
    for (const mood of moods) list.push([`it gets ${mood}`, { mood }]);
    list.push(["it looks like", { state: "" }]);
    return list;
  });
  const key = (c: Condition) =>
    JSON.stringify("state" in c ? { state: "" } : "input" in c && typeof c.is === "number" ? { input: c.input, is: 0 } : c);
  const known = $derived(choices.some(([, c]) => key(c) === key(value)));
</script>

<select class="pill" aria-label={label} value={key(value)} onchange={(e) => set(JSON.parse(e.currentTarget.value))}>
  {#each choices as [text, c]}<option value={key(c)}>{text}</option>{/each}
  {#if !known}<option value={key(value)}>{key(value)}</option>{/if}
</select>
{#if "state" in value}
  <input class="pill" aria-label="State name" placeholder="name" value={value.state} onchange={(e) => set({ state: e.currentTarget.value.trim() })} />
{:else if "input" in value && typeof value.is === "number"}
  {@const input = value.input}
  <input class="pill" type="number" aria-label="Value" value={value.is} onchange={(e) => set({ input, is: e.currentTarget.valueAsNumber || 0 })} />
{/if}
