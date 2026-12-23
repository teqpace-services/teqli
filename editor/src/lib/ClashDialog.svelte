<script lang="ts">
  import Dialog from "./Dialog.svelte";
  import type { Clash } from "./cells";
  import { boxOf, type Doc, type Rect } from "./model";
  import { online } from "./online.svelte";
  import { type Project, split } from "./project";
  import { pictureOf } from "./still";

  /** After working apart: the same thing was changed twice. Everything else is joined already. */
  const { mine, theirs, clashes }: { mine: Doc; theirs: Doc; clashes: Clash[] } = $props();
  const a = $derived(split(mine)), b = $derived(split(theirs));
  let take = $state<Record<string, boolean>>({});
  const layer = (p: Project, c: Clash) => p.parts[c.screen]?.nodes?.find((n) => n.id === c.node);
  const name = (c: Clash) => { const n = layer(a, c) ?? layer(b, c); return n ? n.name || n.look.text?.slice(0, 40) || "A layer" : c.screen ? a.parts[c.screen]?.board.name || b.parts[c.screen]?.board.name || "The screen" : "The project's style"; };
  /** The thing itself with a little around it, or the whole screen. */
  function pic(p: Project, c: Clash) {
    const id = p.parts[c.screen] ? c.screen : p.home, n = c.node ? layer(p, c) : undefined;
    if (c.node && !n) return "";
    if (!n) return pictureOf(p, id);
    // Both pictures show the same place, so one that was moved looks moved.
    const both = [layer(a, c), layer(b, c)].filter((o) => !!o).map((o) => boxOf(o!)), l = Math.min(...both.map((r) => r.x)), t = Math.min(...both.map((r) => r.y));
    const x = { x: l, y: t, width: Math.max(...both.map((r) => r.x + r.width)) - l, height: Math.max(...both.map((r) => r.y + r.height)) - t }, w = Math.max(x.width * 1.4, x.height * 2.2, 60), h = w * 0.62, crop: Rect = { x: x.x + x.width / 2 - w / 2, y: x.y + x.height / 2 - h / 2, width: w, height: h };
    return pictureOf(p, id, crop);
  }
  const done = () => online.choose(new Set(Object.keys(take).filter((k) => take[k])));
</script>

<Dialog title={clashes.length === 1 ? "You both changed the same thing" : `You both changed ${clashes.length} things`} close={done} width={640}>
  <p>While you were away, someone else worked on {clashes.length === 1 ? "it" : "them"} too. Everything else is already joined together.</p>
  <div class="list">{#each clashes as c (c.id)}
    <fieldset><legend>{name(c)}</legend>
      {#each [[false, "Yours", a], [true, "Theirs", b]] as const as [other, label, p]}{@const src = pic(p, c)}
        <label class:on={!!take[c.id] === other}><span>{label}<input type="radio" name={c.id} checked={!!take[c.id] === other} onchange={() => (take[c.id] = other)} /></span>{#if src}<img {src} alt="{name(c)}, {label.toLowerCase()}" />{:else}<em>Taken out</em>{/if}</label>
      {/each}</fieldset>
  {/each}</div>
  <div class="row"><small>The other one stays in History.</small><button class="btn main" onclick={done}>{clashes.length === 1 ? "Use this one" : "Use these"}</button></div>
</Dialog>

<style>
  p { margin: 0 0 1rem; line-height: 1.5; } .list { display: grid; gap: 1rem; max-height: 50vh; overflow: auto; padding: 2px; } fieldset { border: 0; margin: 0; padding: 0; display: grid; grid-template-columns: 1fr 1fr; gap: 0.75rem; } legend { font-weight: 700; color: var(--bright); padding: 0 0 0.5rem; }
  label { display: grid; gap: 0.5rem; padding: 0.625rem; border-radius: 1.25rem; background: var(--field); box-shadow: inset 0 0 0 1px var(--field-line); } label.on { box-shadow: inset 0 0 0 2px var(--accent); } label span { display: flex; justify-content: space-between; align-items: center; font-weight: 700; color: var(--bright); } input { accent-color: var(--accent); width: 1.125rem; height: 1.125rem; margin: 0; }
  img, em { width: 100%; aspect-ratio: 1.6; object-fit: contain; border-radius: 0.75rem; background: #f3f1ea; } em { display: grid; place-items: center; font-style: normal; color: #4c3a52; } .row { display: flex; align-items: center; justify-content: space-between; margin-top: 1.125rem; } small { color: var(--muted); }
</style>
