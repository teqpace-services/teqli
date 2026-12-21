<script lang="ts">
  import Section from "./Section.svelte";
  import { atRest, EASES, statesOf } from "./animate";
  import ColorField from "./ColorField.svelte";
  import { editor } from "./editor.svelte";
  import { find, type StateLook, type TeqNode } from "./model";
  import NumberField from "./NumberField.svelte";

  let { n }: { n: TeqNode } = $props();
  const names = $derived(statesOf(n));
  const open = $derived(editor.stateShown);
  const look = $derived(n.states?.[open] ?? {});

  /** Which state leads to which, read from the reactions. */
  const arrows = $derived((n.behavior?.rules ?? []).flatMap((r) => {
    const to = r.then.find((a) => "state" in a);
    if (!to || !("state" in to) || !to.state) return [];
    const c = [r.when, ...(r.if ?? [])].find((c) => "state" in c);
    const w = r.when;
    const why = "press" in w ? "press" : "swipe" in w ? `swipe ${w.swipe}` : "hover" in w ? (w.hover ? "pointer over" : "pointer away") : "input" in w ? `${w.input}${typeof w.is === "boolean" ? (w.is ? " on" : " off") : ` = ${typeof w.is === "object" ? w.is.input : w.is}`}` : "";
    return [{ from: c && "state" in c ? c.state : "any", to: to.state, why }];
  }));

  function set(patch: Partial<StateLook>) {
    const name = open;
    editor.change((d) => {
      const node = find(d, n.id)!, s = { ...node.states?.[name] } as Record<string, unknown>;
      for (const [k, v] of Object.entries(patch)) v === undefined ? delete s[k] : (s[k] = v);
      const { [name]: _, ...rest } = node.states ?? {};
      node.states = Object.keys(s).length ? { ...node.states, [name]: s as StateLook } : rest;
      if (!Object.keys(node.states).length) delete node.states;
    }, `state ${name} ${Object.keys(patch)}`);
  }
  function add() {
    let name = "active";
    for (let i = 2; names.includes(name); i++) name = `state ${i}`;
    editor.change((d) => { const node = find(d, n.id)!; node.states = { ...node.states, [name]: { scale: 1.1 } }; });
    editor.stateShown = name;
  }
  function rename(to: string) {
    const from = open;
    to = to.trim();
    if (!to || to === from || names.includes(to) || from === "idle") return;
    editor.change((d) => {
      const node = find(d, n.id)!;
      if (node.states?.[from]) { node.states[to] = node.states[from]; delete node.states[from]; }
      for (const r of node.behavior?.rules ?? []) {
        for (const c of [r.when, ...(r.if ?? [])]) if ("state" in c && c.state === from) c.state = to;
        for (const a of r.then) if ("state" in a && a.state === from) a.state = to;
      }
    });
    editor.stateShown = to;
  }
</script>

<Section title="Other looks" id="states" folded={names.length < 2}>
  <div class="chips">
    {#each names as s (s)}
      <button class="btn" class:on={open === s} aria-pressed={open === s} onclick={() => (editor.stateShown = open === s ? "" : s)}>{s}</button>
    {/each}
    <button class="btn" onclick={add}>Add a look</button>
  </div>
  {#if arrows.length}
    <ul class="graph" aria-label="How states change">
      {#each arrows as a}<li><b>{a.from}</b><i>{a.why}</i><b>{a.to}</b></li>{/each}
    </ul>
  {/if}
  {#if open}
    <p class="hint">The canvas shows it in "{open}". {open === "idle" ? "It starts here." : 'Use a sentence with "changes to" to get here.'}</p>
    <div class="grid2">
      {#if open !== "idle"}<label class="field full"><span>Name</span><input aria-label="State name" value={open} onchange={(e) => rename(e.currentTarget.value)} /></label>{/if}
      <NumberField label="Move X" value={look.x ?? 0} set={(v) => set({ x: v || undefined })} />
      <NumberField label="Move Y" value={look.y ?? 0} set={(v) => set({ y: v || undefined })} />
      <NumberField label="Turn °" name="State turn" value={look.rotation ?? 0} set={(v) => set({ rotation: v || undefined })} />
      <NumberField label="Scale" name="State scale" step={0.05} min={0} value={look.scale ?? 1} set={(v) => set({ scale: v === 1 ? undefined : v })} />
      <NumberField label="Opacity" name="State opacity" step={0.05} min={0} max={1} value={look.opacity ?? n.look.opacity ?? 1} set={(v) => set({ opacity: v })} />
      <NumberField label="Takes s" name="Seconds to change" step={0.05} min={0} value={look.duration ?? 0.25} set={(v) => set({ duration: v })} />
      <label class="field full"><span>Motion</span><select aria-label="State motion" value={typeof look.ease === "string" ? look.ease : "inOut"} onchange={(e) => set({ ease: e.currentTarget.value as "in" })}>{#each EASES as [id, name]}<option value={id}>{name}</option>{/each}</select></label>
    </div>
    <div class="gap">
      {#each [["fill", "Fill"], ["stroke", "Outline"], ["textColor", "Text"]] as const as [p, label]}
        {#if look[p] || (p === "textColor" ? n.look.text : n.type !== "text" && n.type !== "image" && n.type !== "group" && (p === "fill" ? !n.look.gradient : n.look.stroke))}
          <ColorField {label} optional value={look[p]} start={String(atRest(n, p)).slice(0, 7)} set={(v) => set({ [p]: v })} />
        {/if}
      {/each}
    </div>
  {/if}
</Section>

<style>
  .chips { display: flex; flex-wrap: wrap; gap: 0.375rem; margin-bottom: 0.5rem; }
  .graph { list-style: none; margin: 0 0 0.5rem; padding: 0; }
  .graph li { display: flex; align-items: center; gap: 0.5rem; padding: 0.1875rem 0; }
  .graph b { font-weight: 600; background: var(--soft); border-radius: 0.75rem; padding: 0.1875rem 0.75rem; }
  .graph i { flex: 1; font-style: normal; color: var(--muted); border-bottom: 1px solid var(--line); position: relative; text-align: center; font-size: 0.75rem; }
  .graph i::after { content: ""; position: absolute; right: 0; bottom: -0.25rem; border: 0.2188rem solid transparent; border-left-color: var(--muted); border-right: 0; }
  .full { grid-column: 1 / -1; }
  .gap { margin-top: 0.5rem; }
</style>
