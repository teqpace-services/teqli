<script lang="ts">
  import { onMount } from "svelte";
  import { editor } from "./editor.svelte";
  import { panels } from "./panels.svelte";

  /** Five short stops, each beside the real thing. */
  const { close }: { close: () => void } = $props();
  const phone = panels.phone;
  const STOPS: { find: string; title: string; text: string; before?: () => void }[] = [
    { find: phone ? "nav.rail [title='Templates']" : "nav.rail .drawers button:first-child", title: "Pick something to start from", text: "A template, or an empty board. This one is yours to play with." },
    { find: ".stage .paper", title: "Click a thing to change it", text: phone ? "Its colour, words and corners come up below." : "Its colour, words and corners are in the little bar beside it.", before: () => { const n = editor.doc.nodes?.findLast((n) => !n.rig && !n.lock); if (n) editor.select([n.id]); } },
    { find: phone ? ".stage .paper" : "[role=tablist][aria-label=Settings] button:last-child", title: "Bring it to life", text: "Open Life and pick how it moves. Point at one to try it on." },
    { find: ".btn.play", title: "Press Play", text: "See it as other people will. Press it, drag it, tease it." },
    { find: "details.share summary", title: "Share the link", text: "Kept in your Google Drive, only you can open it, until you let others look." },
  ];
  let i = $state(0), at = $state.raw<{ x: number; y: number; w: number; h: number } | null>(null), high = $state(150);
  const W = 300, stop = $derived(STOPS[i]);
  function look() { const r = document.querySelector(stop.find)?.getBoundingClientRect(); at = r && r.width ? { x: r.left, y: r.top, w: r.width, h: r.height } : null; }
  $effect(() => { stop.before?.(); look(); const t = setTimeout(look, 250); return () => clearTimeout(t); });
  onMount(() => { addEventListener("resize", look); return () => removeEventListener("resize", look); });
  const big = $derived(!!at && at.w > 320 && at.h > 200);
  const place = $derived.by(() => {
    if (!at || big) return { x: innerWidth / 2 - W / 2, y: at ? Math.min(at.y + 24, innerHeight - high - 90) : innerHeight / 2 - high / 2 };
    const right = at.x + at.w + 16 + W < innerWidth && at.x < 200, below = at.y + at.h + 16 + high < innerHeight;
    return { x: right ? at.x + at.w + 16 : Math.max(12, Math.min(innerWidth - W - 12, at.x + at.w / 2 - W / 2)), y: right ? Math.max(12, at.y) : below ? at.y + at.h + 16 : at.y - high - 16 };
  });
  function end() { close(); try { localStorage.setItem("teqli.toured", "1"); } catch { /* it comes again */ } }
  const focus = (el: HTMLElement) => el.focus();
</script>

<svelte:window onkeydown={(e) => { if (e.key === "Escape") { e.stopPropagation(); end(); } }} />
{#if at && !big}<i class="ring" style:left="{at.x - 6}px" style:top="{at.y - 6}px" style:width="{at.w + 12}px" style:height="{at.h + 12}px"></i>{/if}
<div class="tour" role="dialog" aria-label="A quick look around, {i + 1} of {STOPS.length}" bind:clientHeight={high} style:left="{place.x}px" style:top="{place.y}px">
  <h2>{stop.title}</h2><p>{stop.text}</p>
  <div><span class="dots" aria-hidden="true">{#each STOPS as _, n}<i class:on={n === i}></i>{/each}</span>{#if i < STOPS.length - 1}<button class="skip" onclick={end}>Skip</button>{/if}{#key i}<button class="next" use:focus onclick={() => (i < STOPS.length - 1 ? i++ : end())}>{i < STOPS.length - 1 ? "Next" : "Done"}</button>{/key}</div>
</div>

<style>
  .tour { position: fixed; z-index: 50; width: 300px; max-width: calc(100vw - 24px); padding: 1rem 1.125rem; border-radius: 1.25rem; background: var(--accent); color: #3b0f05; box-shadow: var(--shadow); transition: left 0.25s, top 0.25s; } h2 { margin: 0 0 0.25rem; font-size: 1.1875rem; color: inherit; } p { margin: 0; line-height: 1.45; }
  .tour div { display: flex; align-items: center; gap: 0.5rem; margin-top: 0.875rem; } .dots { flex: 1; display: flex; gap: 0.3125rem; } .dots i { width: 0.4375rem; height: 0.4375rem; border-radius: 1rem; background: rgb(59 15 5 / 0.35); } .dots .on { width: 1.125rem; background: #3b0f05; }
  button { border: 0; border-radius: 2rem; min-height: 2.25rem; padding: 0 0.875rem; font-weight: 700; } .skip { background: none; color: inherit; } .next { background: #3b0f05; color: #fff; }
  .ring { position: fixed; z-index: 49; border-radius: 1rem; box-shadow: 0 0 0 3px var(--accent), 0 0 0 9px var(--glow-strong); pointer-events: none; transition: all 0.25s; }
  @media (max-width: 860px) { button { min-height: 2.75rem; } }
</style>
