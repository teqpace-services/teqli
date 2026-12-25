<script lang="ts">
  import { editor } from "./editor.svelte";
  import Icon, { type IconName } from "./Icon.svelte";
  import type { How, Over, TeqNode } from "./model";
  import { panels } from "./panels.svelte";
  import ScreenPick from "./ScreenPick.svelte";
  import Section from "./Section.svelte";

  /** Where pressing a layer goes, and how the next screen arrives. */
  const { n }: { n: TeqNode } = $props();
  const link = $derived(n.link), how = $derived(link?.how ?? (link?.over ? "own" : "slide")), time = $derived(link?.time ?? 0.3);
  const WAYS: [How, string, IconName][] = [["slide", "Slides in", "right"], ["push", "Pushes", "next"], ["rise", "Rises up", "up"], ["fade", "Fades", "soft"], ["grow", "Grows from it", "focus"], ["move", "Things move", "motion"], ["none", "Just there", "check"]];
  const OVER: [How | "own", string, IconName][] = [["own", "From its side", "right"], ["fade", "Fades", "soft"], ["none", "Just there", "check"]];
  const SIDES: [Over, string][] = [["middle", "in the middle"], ["bottom", "at the bottom"], ["top", "at the top"], ["left", "on the left"], ["right", "on the right"]];
  /** This screen is shown over another: only then is there one to take the place of. */
  const isOver = $derived(editor.all().some((p) => p.nodes?.some((x) => x.link?.to === editor.at && x.link.over)));
  const same = $derived.by(() => {
    if (how !== "move" || !link?.to) return 0;
    const there = new Set(editor.all().find((p) => p.board.id === link.to)?.nodes?.map((x) => `${x.type}\n${x.name}`));
    return (editor.doc.nodes ?? []).filter((x) => x.name && there.has(`${x.type}\n${x.name}`)).length;
  });
  let choosing = $state("");
  const does = $derived(link?.back ? "back" : link?.to || choosing === n.id ? "open" : "");
  function turn(to: string) {
    choosing = to === "open" ? n.id : "";
    if (to === "back") editor.link(n.id, { back: true }); else if (link) editor.link(n.id, undefined);
  }
</script>

<Section title="When pressed" id="link">
  <label class="field"><select aria-label="When pressed" value={does} onchange={(e) => turn(e.currentTarget.value)}><option value="">Nothing more</option><option value="open">Open a screen</option><option value="back">Go back</option></select></label>
  {#if does === "open"}
    <div class="gap"><ScreenPick value={link?.to} not={editor.at} pick={(to) => editor.relink(n.id, { to })} /></div>
    {#if link}
      <label class="field gap"><select aria-label="Where it opens" value={link.over ?? ""} onchange={(e) => editor.relink(n.id, { over: (e.currentTarget.value || undefined) as Over | undefined, how: undefined, dim: undefined, stay: undefined, swap: undefined })}><option value="">In place of this screen</option>{#each SIDES as [id, name]}<option value={id}>Over this screen, {name}</option>{/each}</select></label>
      <div class="sub"><span>How it changes</span><button class="btn small" onclick={() => (editor.playing = true)}><Icon name="play" />Try it</button></div>
      <div class="ways">{#each link.over ? OVER : WAYS as [id, name, icon]}<button class:on={how === id} aria-pressed={how === id} onclick={() => editor.relink(n.id, { how: id === "own" ? undefined : id })}><Icon name={icon} />{name}</button>{/each}</div>
      {#if how === "move"}<p class="hint">{same ? `${same} ${same === 1 ? "layer has" : "layers have"} the same name on both screens and will move to ${same === 1 ? "its" : "their"} new place.` : "Give a layer the same name on both screens, and it moves to its new place."}</p>{/if}
      {#if link.over}
        <label class="row gap"><span class="name">Dim</span><input type="range" min="0" max="0.9" step="0.05" aria-label="How dark the screen behind goes" value={link.dim ?? 0.45} oninput={(e) => editor.relink(n.id, { dim: +e.currentTarget.value })} /><span class="num">{Math.round((link.dim ?? 0.45) * 100)}%</span></label>
        <label class="turn"><span>Pressing outside closes it</span><input type="checkbox" role="switch" checked={!link.stay} onchange={(e) => editor.relink(n.id, { stay: e.currentTarget.checked ? undefined : true })} /></label>
        {#if isOver}<label class="turn"><span>Takes the place of this one</span><input type="checkbox" role="switch" checked={!!link.swap} onchange={(e) => editor.relink(n.id, { swap: e.currentTarget.checked || undefined })} /></label>{/if}
      {/if}
      {#if how !== "none"}
        <label class="row gap"><span class="name">Time</span><input type="range" min="0.1" max="1.2" step="0.05" aria-label="How long it takes" value={time} oninput={(e) => editor.relink(n.id, { time: +e.currentTarget.value })} /><span class="num">{time.toFixed(2)} s</span></label>
        {#if editor.doc.nodes?.some((x) => x.field)}<label class="turn"><span>Only once the fields are filled in right</span><input type="checkbox" role="switch" checked={!!link.check} onchange={(e) => editor.relink(n.id, { check: e.currentTarget.checked || undefined })} /></label>{/if}
        <label class="turn"><span>{link.over ? "Closing" : "Going back"} plays it in reverse</span><input type="checkbox" role="switch" checked={link.reverse !== false} onchange={(e) => editor.relink(n.id, { reverse: e.currentTarget.checked ? undefined : false })} /></label>
      {/if}
    {/if}
  {/if}
  {#if !link && !panels.phone}<p class="hint">You can also drag from the dot beside it to any screen.</p>{/if}
</Section>

<style>
  .gap { margin-top: 0.625rem; } .sub { display: flex; justify-content: space-between; align-items: center; margin: 0.875rem 0 0.5rem; font-weight: 600; color: var(--bright); }
  .small { min-height: 1.875rem; padding: 0.1875rem 0.75rem 0.1875rem 0.5rem; font-size: 0.8125rem; display: flex; align-items: center; gap: 0.3125rem; } .small :global(svg) { width: 1rem; height: 1rem; }
  .ways { display: grid; grid-template-columns: 1fr 1fr; gap: 0.4375rem; } .ways button { border: 0; border-radius: 0.75rem; background: var(--soft); min-height: 2.375rem; padding: 0 0.6875rem; display: flex; align-items: center; gap: 0.5625rem; font-weight: 600; font-size: 0.8438rem; } .ways button:hover { background: var(--softer); }
  .ways .on, .ways .on:hover { box-shadow: 0 0 0 2px var(--accent); background: var(--softer); color: var(--bright); } .ways :global(svg) { width: 1.0625rem; height: 1.0625rem; color: var(--steel); } .ways .on :global(svg) { color: var(--accent); }
  .name { width: 3rem; } .num { width: 3rem; text-align: right; font-variant-numeric: tabular-nums; } input[type="range"] { flex: 1; min-width: 0; }
</style>
