<script lang="ts">
  import { editor } from "./editor.svelte";
  import Icon, { type IconName } from "./Icon.svelte";
  import type { How, TeqNode } from "./model";
  import { panels } from "./panels.svelte";
  import ScreenPick from "./ScreenPick.svelte";
  import Section from "./Section.svelte";

  /** Where pressing a layer goes, and how the next screen arrives. */
  const { n }: { n: TeqNode } = $props();
  const link = $derived(n.link), how = $derived(link?.how ?? "slide"), time = $derived(link?.time ?? 0.3);
  const WAYS: [How, string, IconName][] = [["slide", "Slides in", "right"], ["rise", "Rises up", "up"], ["fade", "Fades", "soft"], ["grow", "Grows from it", "focus"], ["none", "Just there", "check"]];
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
      <div class="sub"><span>How it changes</span><button class="btn small" onclick={() => (editor.playing = true)}><Icon name="play" />Try it</button></div>
      <div class="ways">{#each WAYS as [id, name, icon]}<button class:on={how === id} aria-pressed={how === id} onclick={() => editor.relink(n.id, { how: id })}><Icon name={icon} />{name}</button>{/each}</div>
      {#if how !== "none"}
        <label class="row gap"><span class="name">Time</span><input type="range" min="0.1" max="1.2" step="0.05" aria-label="How long it takes" value={time} oninput={(e) => editor.relink(n.id, { time: +e.currentTarget.value })} /><span class="num">{time.toFixed(2)} s</span></label>
        {#if editor.doc.nodes?.some((x) => x.field)}<label class="turn"><span>Only once the fields are filled in right</span><input type="checkbox" role="switch" checked={!!link.check} onchange={(e) => editor.relink(n.id, { check: e.currentTarget.checked || undefined })} /></label>{/if}
        <label class="turn"><span>Going back plays it in reverse</span><input type="checkbox" role="switch" checked={link.reverse !== false} onchange={(e) => editor.relink(n.id, { reverse: e.currentTarget.checked ? undefined : false })} /></label>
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
