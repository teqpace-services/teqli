<script lang="ts">
  import { instanceOf, setLook } from "./compose";
  import { editor } from "./editor.svelte";
  import Icon from "./Icon.svelte";
  import { find, withParts } from "./model";
  import Section from "./Section.svelte";

  /** Every plain colour in the selection, or in the whole design. Change one and it changes everywhere it's used. */
  const PROPS = ["fill", "stroke", "textColor"] as const;
  type Use = { id: string; prop: (typeof PROPS)[number] };
  const now = $derived.by(() => {
    const by = new Map<string, Use[]>();
    for (const n of editor.selection.length ? withParts(editor.doc, editor.selection) : (editor.doc.nodes ?? [])) {
      const k = n.look;
      if (k.mesh || (n.type === "image" && !k.icon)) continue;
      for (const prop of PROPS) {
        const v = k[prop];
        if (!v || (prop === "textColor" && !k.text) || (prop === "fill" && (k.gradient || n.type === "text")) || (prop === "stroke" && !k.icon && !k.strokeWidth)) continue;
        const key = v.toUpperCase();
        by.set(key, [...(by.get(key) ?? []), { id: n.id, prop }]);
      }
    }
    return [...by].sort((a, b) => b[1].length - a[1].length).slice(0, 12);
  });
  // While one is being picked the list holds still, so two that meet don't melt together under the pointer.
  let held = $state<{ list: [string, Use[]][]; i: number; colour: string } | null>(null);
  const shown = $derived(held ? held.list.map(([c, u], i) => [i === held!.i ? held!.colour : c, u] as [string, Use[]]) : now);
  function paint(i: number, colour: string) {
    held ??= { list: now, i, colour };
    held.i = i; held.colour = colour;
    const uses = held.list[i][1];
    editor.change((d) => { for (const p of PROPS) setLook(d, uses.filter((u) => u.prop === p && find(d, u.id)).map((u) => u.id), { [p]: colour }); }, `used ${i}`);
    editor.repaint(uses.map((u) => u.id));
  }
  function open(e: MouseEvent & { currentTarget: HTMLElement }, i: number, colour: string) {
    const r = e.currentTarget.getBoundingClientRect();
    held = { list: now, i, colour };
    editor.picking = { label: "Everywhere", x: r.left > innerWidth / 2 ? r.left - 300 : r.right + 12, y: r.top - 120, value: () => held?.colour ?? colour, set: (v) => v && paint(i, v) };
  }
  $effect(() => { if (!editor.picking) held = null; });
  const pick = (uses: Use[]) => { editor.inside = ""; editor.select([...new Set(uses.map((u) => instanceOf(editor.doc, find(editor.doc, u.id))?.id ?? u.id))]); };
</script>

{#if shown.length > (editor.selection.length ? 1 : 0)}
  <Section title={editor.selection.length ? "Its colours" : "Colours in this design"} id="used">
    <div class="list">
      {#each shown as [colour, uses], i}
        <div class="one">
          <button class="swatch" title="Change it everywhere" aria-label="{colour}, used {uses.length} times" onclick={(e) => open(e, i, colour)}><i style:background={colour}></i><span>{colour}</span></button>
          <button class="tiny" title="Select the {uses.length} that use it" aria-label="Select what uses {colour}" onclick={() => pick(uses)}>{#if uses.length > 1}{uses.length}{:else}<Icon name="select" />{/if}</button>
        </div>
      {/each}
    </div>
  </Section>
{/if}

<style>
  .list { display: grid; grid-template-columns: 1fr 1fr; gap: 0.25rem 0.5rem; }
  .one { display: flex; align-items: center; min-width: 0; border-radius: 0.625rem; }
  .one:hover { background: var(--soft); }
  .swatch { display: flex; align-items: center; gap: 0.5rem; flex: 1; min-width: 0; padding: 0.25rem; border: 0; background: none; text-align: left; font-size: 0.7812rem; font-variant-numeric: tabular-nums; }
  i { flex: none; width: 1.5rem; height: 1.5rem; border-radius: 0.5rem; box-shadow: inset 0 0 0 1px rgb(128 110 140 / 0.5); }
  .tiny { width: 1.5rem; height: 1.5rem; font-size: 0.75rem; font-weight: 600; }
  .tiny :global(svg) { width: 0.875rem; height: 0.875rem; }
</style>
