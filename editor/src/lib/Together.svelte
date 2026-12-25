<script lang="ts">
  import { editor } from "./editor.svelte";
  import Face from "./Face.svelte";
  import { boxOf, find, type TeqNode } from "./model";
  import NoteThread from "./NoteThread.svelte";
  import { untrack } from "svelte";
  import { colourOf, online } from "./online.svelte";
  import { panels } from "./panels.svelte";
  import { rectOf } from "./project";

  /** Over the canvas: where the others are, what they picked, and the comments. */
  const spot = (screen: string) => { const p = editor.part(screen), here = rectOf(editor.doc); if (!p || (panels.phone && screen !== editor.at)) return null; const r = rectOf(p); return !editor.many ? { ...r, x: 0, y: 0 } : editor.screens.some((s) => s.board.id === screen) ? { ...r, x: r.x - here.x, y: r.y - here.y } : null; };
  const onScreen = (x: number, y: number): [number, number] => [x * editor.zoom + editor.pan.x, y * editor.zoom + editor.pan.y];
  function placed(screen = editor.at, node: string | undefined, x: number, y: number): [number, number] | null {
    const s = spot(screen), n = node && editor.part(screen)?.nodes?.find((o) => o.id === node);
    if (!s) return null;
    if (n) { const b = boxOf(n); return onScreen(s.x + b.x + x * b.width, s.y + b.y + y * b.height); }
    return onScreen(s.x + x * s.width, s.y + y * s.height);
  }
  const pins = $derived(online.notes.filter((n) => !n.parent && !n.done).flatMap((n) => { const at = placed(n.screen || editor.at, n.node, n.x, n.y); return at ? [{ n, at }] : []; }));
  const others = $derived(online.people.filter((p) => p.at?.screen && p.user !== online.me?.id).flatMap((p) => { const s = spot(p.at!.screen!); return s ? [{ p, s, colour: colourOf(p.user ?? p.id) }] : []; }));
  const open = $derived(online.note ? ("id" in online.note ? online.notes.find((n) => n.id === (online.note as { id: string }).id) : null) : null);
  const at = $derived(!online.note ? null : open ? placed(open.screen || editor.at, open.node, open.x, open.y) : "id" in online.note ? null : placed(online.note.screen, online.note.node, online.note.x, online.note.y));
  const box = (n: TeqNode) => { const b = boxOf(n); return b; };

  let host = $state<HTMLElement>();
  function moved(e: PointerEvent) {
    if (e.buttons) online.touch();
    if (!online.people.length || !host) return;
    const r = host.getBoundingClientRect(), x = (e.clientX - r.left - editor.pan.x) / editor.zoom, y = (e.clientY - r.top - editor.pan.y) / editor.zoom;
    online.at({ x: Math.round(x), y: Math.round(y), screen: editor.at, picked: editor.guest ? [] : editor.selection.slice(0, 20) });
  }
  $effect(() => { const picked = editor.selection.join(); void picked; if (online.people.length) online.at({ screen: editor.at, picked: editor.guest ? [] : editor.selection.slice(0, 20) }); });

  // What part of which screen I see, for whoever goes along with me.
  let wide = $state(0), high = $state(0);
  $effect(() => { void editor.zoom; void editor.pan.x; void editor.pan.y; const screen = editor.at; if (online.people.length && wide) { const v = editor.seen(wide, high); untrack(() => online.at({ screen, view: v })); } });

  // Going along with somebody: my screen glides to where theirs is, until I move it myself.
  const leader = $derived(online.people.find((p) => p.id === online.following));
  $effect(() => {
    if (!online.following) return;
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0, set: string | null = null;
    const now = () => `${editor.at} ${editor.zoom} ${editor.pan.x} ${editor.pan.y}`;
    const go = () => {
      if (set !== null && set !== now()) return online.follow("");
      const at = untrack(() => online.people.find((p) => p.id === online.following)?.at);
      if (at?.view && at.screen && editor.still) {
        let jump = calm || set === null;
        if (at.screen !== editor.at && editor.part(at.screen)) { editor.go(at.screen); jump = true; }
        const from = { zoom: editor.zoom, ...editor.pan };
        if (at.screen === editor.at) {
          editor.frame(at.view, wide, high, 16);
          const k = 0.3, far = Math.abs(editor.pan.x - from.x) + Math.abs(editor.pan.y - from.y) + Math.abs(editor.zoom - from.zoom) * 500;
          if (!jump && far > 0.5) { const z = from.zoom * (editor.zoom / from.zoom) ** k; editor.pan = { x: from.x + (editor.pan.x - from.x) * k, y: from.y + (editor.pan.y - from.y) * k }; editor.zoom = z; }
        }
      }
      set = now();
      raf = requestAnimationFrame(go);
    };
    raf = requestAnimationFrame(go);
    return () => cancelAnimationFrame(raf);
  });

  /** A comment belongs to the layer under it, so it moves along with it. */
  function put(e: PointerEvent) {
    e.preventDefault(); e.stopPropagation();
    const r = host!.getBoundingClientRect(), x = (e.clientX - r.left - editor.pan.x) / editor.zoom, y = (e.clientY - r.top - editor.pan.y) / editor.zoom;
    const on = editor.many ? editor.screens.find((p) => { const s = spot(p.board.id); return s && x >= s.x && y >= s.y && x <= s.x + s.width && y <= s.y + s.height; }) : undefined;
    const screen = on?.board.id ?? editor.at, s = spot(screen)!, bx = x - s.x, by = y - s.y;
    const node = editor.part(screen).nodes?.findLast((n) => { const b = boxOf(n); return n.type !== "group" && n.look.opacity !== 0 && bx >= b.x && by >= b.y && bx <= b.x + b.width && by <= b.y + b.height; }), b = node && box(node);
    online.noting = false;
    online.note = { screen, ...(node && { node: node.part ?? node.id }), x: b && !node!.part ? (bx - b.x) / b.width : bx / s.width, y: b && !node!.part ? (by - b.y) / b.height : by / s.height };
    if (node?.part) { const whole = find(editor.doc, node.part), w = whole && boxOf(whole); if (w) online.note = { screen, node: node.part, x: (bx - w.x) / w.width, y: (by - w.y) / w.height }; }
  }
</script>

<svelte:window onpointermove={moved} onpointerup={online.touch} oninput={online.touch} onclick={online.touch} onkeydown={(e) => { online.touch(); if (e.key === "Escape" && online.following && !online.noting && !online.note) { e.stopPropagation(); online.follow(""); } if (e.key === "Escape" && (online.noting || online.note)) { e.stopPropagation(); online.noting = false; online.note = null; } }} />

<div class="together" class:up={!!online.note || online.noting} bind:this={host} bind:clientWidth={wide} bind:clientHeight={high}>
  {#if leader}<div class="along" style:--c={colourOf(leader.user ?? leader.id)}></div>{/if}
  {#each others as { p, s, colour } (p.id)}
    {#each p.at!.picked ?? [] as id}{@const n = editor.part(p.at!.screen!)?.nodes?.find((o) => o.id === id)}{#if n}{@const b = boxOf(n)}{@const [x, y] = onScreen(s.x + b.x, s.y + b.y)}<i class="picked" style:left="{x}px" style:top="{y}px" style:width="{b.width * editor.zoom}px" style:height="{b.height * editor.zoom}px" style:border-color={colour}></i>{/if}{/each}
    {#if p.at!.x !== undefined && p.at!.y !== undefined}{@const [x, y] = onScreen(s.x + p.at!.x, s.y + p.at!.y)}<span class="pointer" style:translate="{x}px {y}px" style:--c={colour}><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 2.5 16.5 8 10.3 10.3 8 16.5Z" fill={colour} stroke="#1c1524" stroke-width="1.4" stroke-linejoin="round" /></svg><b>{p.name}</b></span>{/if}
  {/each}
  {#each pins as { n, at } (n.id)}<button class="pin" class:on={open?.id === n.id} aria-label="Comment by {n.name}: {n.body}" style:left="{at[0]}px" style:top="{at[1]}px" onclick={() => (online.note = open?.id === n.id ? null : { id: n.id })}><Face name={n.name} who={n.userId ?? n.name} size={26} /></button>{/each}
  {#if online.noting}<!-- svelte-ignore a11y_no_static_element_interactions --><div class="catch" onpointerdown={put}><p>Press where it belongs</p></div>{/if}
  {#if online.note && (at || panels.phone)}{#key open?.id ?? "new"}<NoteThread note={open ?? null} x={at?.[0] ?? 0} y={at?.[1] ?? 0} />{/key}{/if}
</div>

<style>
  .along { position: absolute; inset: 0; border: 4px solid var(--c); border-radius: inherit; }
  .together { position: absolute; inset: 0; pointer-events: none; overflow: hidden; z-index: 1; } .up { z-index: 3; }
  .pointer { position: absolute; left: 0; top: 0; transition: translate 0.09s linear; } .pointer svg { width: 1.25rem; height: 1.25rem; display: block; } .pointer b { position: absolute; left: 0.875rem; top: 1rem; background: var(--c); color: #1c1524; font-size: 0.75rem; padding: 0.125rem 0.5rem; border-radius: 0.25rem 0.75rem 0.75rem; white-space: nowrap; }
  .picked { position: absolute; border: 2px solid; border-radius: 2px; }
  .pin { position: absolute; pointer-events: auto; border: 0; padding: 0.1875rem; background: #f7f0f4; border-radius: 50% 50% 50% 0.1875rem; translate: 0 -100%; box-shadow: 0 0.375rem 1rem -0.25rem rgb(0 0 0 / 0.5); display: grid; } .pin:hover, .on { background: var(--accent); }
  .catch { position: absolute; inset: 0; pointer-events: auto; cursor: crosshair; touch-action: none; } .catch p { position: absolute; top: 5.5rem; left: 50%; translate: -50% 0; margin: 0; background: var(--on); color: var(--on-ink); font-weight: 600; border-radius: 2rem; padding: 0.5rem 1rem; }
  @media (max-width: 860px) { .pin { padding: 0.375rem; } .catch p { top: 1rem; } }
</style>
