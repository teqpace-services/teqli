<script lang="ts">
  import { editor } from "./editor.svelte";
  import Icon from "./Icon.svelte";
  import { type Bind, boxOf, type Field, type FieldKind, find, holderOf, type Input, type TeqNode } from "./model";
  import NumberField from "./NumberField.svelte";
  import Section from "./Section.svelte";
  import { KINDS } from "./uses";

  /** What someone can do with a layer: type in it, drag it, or watch it follow a number. */
  const { n }: { n: TeqNode } = $props();
  const own = (f: (n: TeqNode) => void, tag = "") => editor.change((d) => f(find(d, n.id)!), tag && `${n.id} ${tag}`);
  const numbers = $derived((editor.doc.inputs ?? []).filter((i) => i.type === "number"));
  const field = (patch: Partial<Field>) => own((x) => { const f = { ...x.field, ...patch } as Record<string, unknown>; for (const k of Object.keys(f)) if (f[k] === undefined || f[k] === "") delete f[k]; x.field = f as Field; }, `field ${Object.keys(patch)}`);
  const PROPS: [Bind["property"], string, (n: TeqNode) => [number, number]][] = [
    ["x", "Across", () => [-100, 0]], ["y", "Down", () => [60, 0]], ["rotation", "Turn", () => [0, 180]], ["scale", "Size", () => [0.5, 1]], ["scaleX", "Width", () => [0, 1]], ["scaleY", "Height", () => [0, 1]], ["opacity", "See-through", () => [0, 1]], ["write", "Words written", () => [0, 1]],
  ];
  /** A number to follow: one there is, or a new one. */
  function number(d: { inputs?: Input[] }, want = "amount"): string {
    const there = d.inputs?.find((i) => i.type === "number");
    if (there) return there.id;
    let id = want;
    for (let k = 2; d.inputs?.some((i) => i.id === id); k++) id = want + k;
    d.inputs = [...(d.inputs ?? []), { id, type: "number", default: 0 }];
    return id;
  }
  function type(on: boolean) {
    own((x) => {
      if (!on) return void delete x.field;
      x.field = { kind: "text", label: x.name && !/^Text \d+$/.test(x.name) ? x.name : "" };
      x.look.wrap = true; x.look.align ??= "left";
      if (x.look.width < 240) { x.look.x += (240 - x.look.width) / 2; x.look.width = 240; } // room to type
    });
  }
  function drag(on: boolean) { own((x) => { if (on) x.drag = { axis: "both" }; else delete x.drag; }); }
  const bind = (i: number, patch: Partial<Bind>) => own((x) => Object.assign(x.bind![i], patch), `bind ${i} ${Object.keys(patch)}`);
  const inside = $derived(holderOf(editor.doc, n));
  const pick = (v: string, set: (id: string) => void) => { if (v !== "+") return set(v); let id = ""; editor.change((d) => { id = "amount"; for (let k = 2; d.inputs?.some((i) => i.id === id); k++) id = `amount${k}`; d.inputs = [...(d.inputs ?? []), { id, type: "number", default: 0 }]; }); set(id); };
</script>

{#snippet which(label: string, now: string | undefined, set: (id: string) => void, none = "")}
  <label class="field"><span>{label}</span><select aria-label={label} value={now ?? ""} onchange={(e) => pick(e.currentTarget.value, set)}>{#if none}<option value="">{none}</option>{/if}{#each numbers as i}<option value={i.id}>{i.id}</option>{/each}<option value="+">A new number</option></select></label>
{/snippet}

<Section title="Using it" id="using" folded={!n.field && !n.drag && !n.bind && !n.counts && !n.stops && !n.access}>
  {#if n.type === "text"}
    <label class="turn"><span>People can type here</span><input type="checkbox" role="switch" checked={!!n.field} onchange={(e) => type(e.currentTarget.checked)} /></label>
    {#if n.field}{@const f = n.field}
      <div class="in">
        <label class="field"><span>What</span><select aria-label="What people type" value={f.kind ?? "text"} onchange={(e) => field({ kind: e.currentTarget.value as FieldKind })}>{#each KINDS as [id, name]}<option value={id}>{name}</option>{/each}</select></label>
        <label class="field"><span>Name</span><input aria-label="Name of the field" placeholder="What a screen reader says" value={f.label ?? ""} onchange={(e) => field({ label: e.currentTarget.value.trim() })} /></label>
        <p class="hint">The words drawn here show until someone types.</p>
        <div class="grid2"><NumberField label="Most" name="Most letters" min={0} max={5000} value={f.max ?? 0} set={(v) => field({ max: v || undefined })} />{#if f.kind === "amount"}<label class="field"><span>Sign</span><input aria-label="Sign of the money" value={f.currency ?? ""} placeholder="₦" onchange={(e) => field({ currency: e.currentTarget.value })} /></label>{/if}</div>
        <label class="turn"><span>Must be filled in</span><input type="checkbox" role="switch" checked={!!f.required} onchange={(e) => field({ required: e.currentTarget.checked || undefined })} /></label>
        <label class="turn"><span>Offer what the phone knows</span><input type="checkbox" role="switch" checked={f.autofill !== false} onchange={(e) => field({ autofill: e.currentTarget.checked ? undefined : false })} /></label>
        <label class="field"><span>If wrong</span><input aria-label="What it says when it is wrong" placeholder="Use a whole email, like ada@me.com" value={f.wrong ?? ""} onchange={(e) => field({ wrong: e.currentTarget.value.trim() })} /></label>
      </div>
    {/if}
  {/if}

  <label class="turn"><span>It can be dragged</span><input type="checkbox" role="switch" checked={!!n.drag} onchange={(e) => drag(e.currentTarget.checked)} /></label>
  {#if n.drag}{@const g = n.drag}
    <div class="in">
      <div class="seg wide" role="group" aria-label="Which way">{#each [["both", "Anywhere"], ["x", "Across"], ["y", "Up and down"]] as const as [id, name]}<button aria-pressed={(g.axis ?? "both") === id} onclick={() => own((x) => { x.drag!.axis = id; })}>{name}</button>{/each}</div>
      <label class="field"><span>Stays</span><select aria-label="Where it stays" value={g.within ? "in" : ""} onchange={(e) => { const v = e.currentTarget.value; own((x) => { if (v) x.drag!.within = inside ? boxOf(inside) : { x: 0, y: 0, width: editor.doc.board.width, height: editor.doc.board.height }; else delete x.drag!.within; }); }}><option value="">Anywhere</option><option value="in">{inside ? `In ${inside.name}` : "On the board"}</option></select></label>
      {#if g.within && g.axis !== "both"}{@render which("Says how far, 0 to 1", g.input, (id) => own((x) => { if (id) x.drag!.input = id; else delete x.drag!.input; }), "Nothing")}
        <NumberField label="Stops" name="Even stops" min={0} max={50} value={g.steps ?? 0} set={(v) => own((x) => { if (v >= 2) x.drag!.steps = Math.round(v); else delete x.drag!.steps; }, "steps")} />{/if}
      <label class="turn"><span>Springs back when let go</span><input type="checkbox" role="switch" checked={!!g.back} onchange={(e) => { const on = e.currentTarget.checked; own((x) => { if (on) x.drag!.back = true; else delete x.drag!.back; }); }} /></label>
    </div>
  {/if}

  {#each n.bind ?? [] as b, i}
    <div class="in bound"><div class="row"><b>{PROPS.find(([p]) => p === b.property)?.[1] ?? b.property} follows a number</b><button class="tiny" aria-label="Stop following" title="Stop following" onclick={() => own((x) => { x.bind!.splice(i, 1); if (!x.bind!.length) delete x.bind; })}><Icon name="minus" /></button></div>
      <div class="grid2"><label class="field"><select aria-label="What follows" value={b.property} onchange={(e) => { const p = PROPS.find(([id]) => id === e.currentTarget.value)!; bind(i, { property: p[0], to: p[2](n) }); }}>{#each PROPS as [id, name]}<option value={id}>{name}</option>{/each}</select></label>{@render which("Number", b.input, (input) => bind(i, { input }))}</div>
      <div class="grid2"><NumberField label="From" name="Number, from" step={0.1} value={b.from[0]} set={(v) => bind(i, { from: [v, b.from[1]] })} /><NumberField label="To" name="Number, to" step={0.1} value={b.from[1]} set={(v) => bind(i, { from: [b.from[0], v] })} /></div>
      <div class="grid2"><NumberField label="Gives" name="Gives, from" step={0.1} value={b.to[0]} set={(v) => bind(i, { to: [v, b.to[1]] })} /><NumberField label="to" name="Gives, to" step={0.1} value={b.to[1]} set={(v) => bind(i, { to: [b.to[0], v] })} /></div></div>
  {/each}
  <button class="btn add" onclick={() => editor.change((d) => { const x = find(d, n.id)!, input = number(d), p = PROPS.find(([id]) => !x.bind?.some((b) => b.property === id)) ?? PROPS[0]; x.bind = [...(x.bind ?? []), { input, property: p[0], from: [0, 1], to: p[2](x) }]; })}><Icon name="plus" />Follow a number</button>

  {#if n.type === "text" && !n.field}
    <label class="turn"><span>Its words show a number</span><input type="checkbox" role="switch" checked={!!n.counts} onchange={(e) => { const on = e.currentTarget.checked; editor.change((d) => { const x = find(d, n.id)!; if (on) x.counts = { input: number(d) }; else delete x.counts; }); }} /></label>
    {#if n.counts}{@const c = n.counts}<div class="in">{@render which("Which", c.input, (id) => own((x) => { x.counts!.input = id; }))}
      <div class="grid2"><label class="field"><span>Before</span><input aria-label="Before the number" value={c.before ?? ""} onchange={(e) => { const v = e.currentTarget.value; own((x) => { x.counts!.before = v || undefined; }); }} /></label><label class="field"><span>After</span><input aria-label="After the number" value={c.after ?? "%"} onchange={(e) => { const v = e.currentTarget.value; own((x) => { x.counts!.after = v; }); }} /></label></div>
      <div class="grid2"><NumberField label="Times" value={c.times ?? 100} set={(v) => own((x) => { x.counts!.times = v; }, "times")} /><NumberField label="Places" name="Places after the point" min={0} max={6} value={c.places ?? 0} set={(v) => own((x) => { x.counts!.places = v || undefined; }, "places")} /></div></div>{/if}
  {/if}

  <label class="turn"><span>A press stops here</span><input type="checkbox" role="switch" checked={!!n.stops} onchange={(e) => { const on = e.currentTarget.checked; own((x) => { if (on) x.stops = true; else delete x.stops; }); }} /></label>
  {#if !n.field}<label class="field gap"><span>Read aloud as</span><input aria-label="What a screen reader says" placeholder={n.look.text || n.name || "What it is"} value={n.access?.label ?? ""} onchange={(e) => { const v = e.currentTarget.value.trim(); own((x) => { const { label: _, ...rest } = x.access ?? {}; const a = v ? { ...rest, label: v } : rest; if (Object.keys(a).length) x.access = a; else delete x.access; }); }} /></label>{/if}
</Section>

<style>
  .turn { display: flex; align-items: center; justify-content: space-between; gap: 0.625rem; min-height: 2.125rem; } .in { display: grid; gap: 0.5rem; padding: 0.25rem 0 0.625rem; } .bound { background: var(--soft); border-radius: 0.875rem; padding: 0.5rem 0.625rem 0.625rem; margin-bottom: 0.5rem; } .bound .row { justify-content: space-between; } .hint { margin: 0; } .add { display: inline-flex; align-items: center; gap: 0.375rem; margin: 0.25rem 0; } .add :global(svg) { width: 1rem; } .gap { margin-top: 0.5rem; }
</style>
