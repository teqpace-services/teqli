<script lang="ts">
  import { ALIVE, enliven, still } from "./alive";
  import AliveList from "./AliveList.svelte";
  import { editor } from "./editor.svelte";
  import { instanceOf, outermost } from "./compose";

  const n = $derived(editor.one);
  const from = $derived(n && instanceOf(editor.doc, n));
  const moving = $derived((editor.doc.nodes ?? []).filter((x) => x.behavior || x.tracks?.length));
  const now = $derived(n && (n.behavior || n.tracks?.length));

  /** Everything arrives, one after the other, from the back to the front. */
  function all(id: string) {
    const preset = ALIVE.find((a) => a.id === id)!;
    editor.change((d) => outermost(d, d.nodes!.map((x) => x.id)).filter((x) => !x.rig).forEach((x, i, them) => enliven(d, x.id, preset, (i * Math.min(1, 12 / them.length)))));
    editor.say("Press Play to see it.");
  }
</script>

{#if from}
  <section class="section"><p class="hint">This is a copy of a component and moves the way its main one does. Switch to Pro to change that.</p></section>
{:else if n}
  {#if now}
    <section class="section"><p>This layer is alive.</p>
      <div class="row"><button class="btn" onclick={() => (editor.playing = true)}>Play it</button><button class="btn" onclick={() => editor.change((d) => still(d, n.id))}>Keep it still</button></div>
      <p class="hint">Pick another below to change how it moves.</p></section>
  {/if}
  <AliveList node={n} full />
{:else}
  <section class="section">
    <h2>The whole design</h2>
    <div class="row wrap">
      <button class="btn" onclick={() => all("bounce-in")}>Everything bounces in</button>
      <button class="btn" onclick={() => all("slide-up")}>Everything slides up</button>
      <button class="btn" onclick={() => all("fade-in")}>Everything fades in</button>
    </div>
    {#if moving.length}
      <p class="hint">{moving.length} {moving.length === 1 ? "layer moves" : "layers move"} in this design.</p>
      <button class="btn" onclick={() => editor.change((d) => { for (const x of moving) still(d, x.id); })}>Keep everything still</button>
    {/if}
    <p class="hint">Or select one thing and choose how it lives.</p>
  </section>
{/if}
