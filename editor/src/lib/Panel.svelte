<script lang="ts">
  import type { Snippet } from "svelte";
  import { editor } from "./editor.svelte";
  import Icon from "./Icon.svelte";
  import { EDGE, LEAST, MOST, type PanelId, panels, type Spot } from "./panels.svelte";

  /** A panel that floats. Drag its top to move it, its edges to size it. `art` is its picture when folded. */
  interface Props { id: PanelId; name: string; folded?: string; art: Snippet; close?: () => void; children: Snippet }
  const { id, name, folded = name, art, close, children }: Props = $props();
  const p = $derived(panels.places[id]);
  const least = $derived(id === "look" || id === "past" ? 286 : LEAST.w);
  let el = $state<HTMLElement>(), held = $state<{ x: number; y: number; w: number; h: number } | null>(null), sizing = $state<{ w: number; h: number } | null>(null);
  /** The side that faces the canvas is the one that stretches. */
  const side = $derived(p.at === "right" || (p.at === "free" && p.x + p.w / 2 > panels.area.width / 2) ? "left" : "right");

  function grab(e: PointerEvent) {
    const on = e.target as Element;
    if (e.button || panels.phone || !on.closest("[data-grab]") || on.closest("input, select, textarea, label, details, .edge")) return;
    const x0 = e.clientX, y0 = e.clientY, box = el!.getBoundingClientRect(), from = el!.offsetParent!.getBoundingClientRect(), main = el!.closest("main")!.getBoundingClientRect();
    let moved = false;
    const move = (m: PointerEvent) => {
      if (!moved && Math.hypot(m.clientX - x0, m.clientY - y0) < 7) return;
      moved = true;
      held = { x: box.left - from.left + m.clientX - x0, y: box.top - from.top + m.clientY - y0, w: box.width, h: box.height };
      const px = m.clientX - main.left, py = m.clientY - main.top, wide = id === "time";
      let to: Spot = "free";
      if (wide) { if (py > panels.area.height - 130) to = "bottom"; }
      else if (px < 200) to = "left";
      else if (px > panels.area.width - 220) to = "right";
      panels.moving = { id, to };
    };
    const end = (u: PointerEvent) => {
      removeEventListener("pointermove", move); removeEventListener("pointerup", end); removeEventListener("pointercancel", end);
      const to = panels.moving?.to;
      panels.moving = null;
      if (!moved) return void (held = null);
      // The press that began on a button must not also click it.
      const swallow = (c: Event) => { c.stopPropagation(); c.preventDefault(); };
      addEventListener("click", swallow, true);
      setTimeout(() => removeEventListener("click", swallow, true));
      const now = el!.getBoundingClientRect();
      held = null;
      if (u.type !== "pointerup") return;
      if (to === "free") panels.set(id, { at: "free", w: Math.round(box.width), ...(id === "time" ? { h: Math.round(box.height) } : {}), ...panels.within(now.left - main.left, now.top - main.top, box.width) });
      else if (to) panels.dock(id, to, (middle(to) ?? 0) > u.clientY);
    };
    addEventListener("pointermove", move); addEventListener("pointerup", end); addEventListener("pointercancel", end);
  }
  /** The middle of the panel that is on that side already. */
  function middle(to: Spot) {
    const there = el!.closest("main")!.querySelector(`.side.${to} > .float:not(.held)`)?.getBoundingClientRect();
    return there && there.top + there.height / 2;
  }

  function stretch(e: PointerEvent & { currentTarget: HTMLElement }, across: boolean, down: boolean) {
    if (e.button) return;
    e.preventDefault(); e.stopPropagation();
    const grip = e.currentTarget, x0 = e.clientX, y0 = e.clientY, box = el!.getBoundingClientRect(), x = p.x, up = p.at === "bottom" ? -1 : 1, way = side === "left" ? -1 : 1;
    grip.setPointerCapture(e.pointerId);
    sizing = { w: box.width, h: box.height };
    const move = (m: PointerEvent) => {
      const patch: { w?: number; h?: number; x?: number } = {};
      if (across) {
        patch.w = Math.round(Math.max(least, Math.min(id === "time" ? 2400 : MOST.w, box.width + (m.clientX - x0) * way)));
        if (p.at === "free" && way < 0) patch.x = Math.round(x + box.width - patch.w);
      }
      if (down) patch.h = Math.round(Math.max(LEAST.h, Math.min(panels.area.height - 160, box.height + (m.clientY - y0) * up)));
      panels.set(id, patch);
      const now = el!.getBoundingClientRect();
      sizing = { w: Math.round(now.width), h: Math.round(now.height) };
    };
    grip.addEventListener("pointermove", move);
    grip.addEventListener("lostpointercapture", () => { grip.removeEventListener("pointermove", move); sizing = null; }, { once: true });
  }
  function nudge(e: KeyboardEvent, across: boolean) {
    const by = { ArrowRight: 16, ArrowLeft: -16, ArrowDown: 16, ArrowUp: -16 }[e.key];
    if (!by || across !== /Left|Right/.test(e.key)) return;
    e.preventDefault(); e.stopPropagation();
    if (across) panels.set(id, { w: Math.max(least, Math.min(MOST.w, p.w + by * (side === "left" ? -1 : 1))) });
    else panels.set(id, { h: Math.max(LEAST.h, Math.min(panels.area.height - 160, el!.offsetHeight + by * (p.at === "bottom" ? -1 : 1))) });
  }
  function menu(e: MouseEvent) {
    if (panels.phone || (e.target as Element).closest("input, textarea")) return;
    e.preventDefault(); e.stopPropagation();
    editor.menuAt = { x: e.clientX, y: e.clientY, under: [], items: [
      [...(id !== "time" ? [...(p.at !== "left" ? [{ name: "Move to the left side", icon: "left" as const, run: () => panels.dock(id, "left") }] : []), ...(p.at !== "right" ? [{ name: "Move to the right side", icon: "right" as const, run: () => panels.dock(id, "right") }] : [])] : p.at !== "bottom" ? [{ name: "Move to the bottom", icon: "bottom" as const, run: () => panels.dock(id, "bottom") }] : []),
        ...(p.at !== "free" ? [{ name: "Let it float", icon: "free" as const, run: () => { const b = el!.getBoundingClientRect(), m = el!.closest("main")!.getBoundingClientRect(); panels.set(id, { at: "free", w: Math.round(b.width), ...panels.within(b.left - m.left + (p.at === "right" ? -60 : 60), Math.min(b.top - m.top + 30, panels.area.height - 300), b.width) }); } }] : []),
        { name: "Fold it away", icon: "minus", run: () => panels.fold(id) }],
      [{ name: "Its usual size", icon: "ratio", run: () => panels.set(id, { w: id === "look" || id === "past" ? 318 : 254, h: id === "time" ? 262 : 0 }) }, { name: "Put panels back", icon: "undo", run: () => panels.reset() }],
    ] };
  }
  const style = $derived.by(() => {
    if (panels.phone) return "";
    if (held) return `position:absolute;left:${held.x}px;top:${held.y}px;width:${held.w}px;height:${held.h}px`;
    const size = `width:${p.at === "bottom" ? "auto" : `${p.w}px`};${p.h ? `height:${p.h}px;` : ""}`;
    return p.at === "free" ? `${size}left:${p.x}px;top:${p.y}px;max-height:calc(100% - ${p.y + EDGE}px)` : size;
  });
</script>

{#if p.folded && !panels.phone}
  <button class="pill" class:free={p.at === "free"} style:left={p.at === "free" ? `${p.x}px` : undefined} style:top={p.at === "free" ? `${p.y}px` : undefined} aria-label="Open {folded}" onclick={() => panels.fold(id, false)}>
    <span class="pic">{@render art()}</span>{folded}<Icon name="plus" /></button>
{:else}
  <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
  <aside class="float {p.at}" class:held class:sizing aria-label={name} bind:this={el} {style} onpointerdown={grab} oncontextmenu={menu}>
    {#if panels.phone}<div class="pull"><i></i><button class="btn" onclick={() => close?.()}>Done</button></div>{/if}
    <div class="scroll">{@render children()}</div>
    {#if !panels.phone && !held}
      {#if p.at !== "bottom"}
        <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
        <div class="edge across {side}" role="separator" aria-orientation="vertical" aria-label="Width of {name}" aria-valuenow={p.w} aria-valuemin={least} aria-valuemax={MOST.w} tabindex="0"
          onpointerdown={(e) => stretch(e, true, false)} ondblclick={() => panels.set(id, { w: id === "look" || id === "past" ? 318 : 254 })} onkeydown={(e) => nudge(e, true)}></div>
      {/if}
      <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
      <div class="edge down" class:above={p.at === "bottom"} role="separator" aria-orientation="horizontal" aria-label="Height of {name}" aria-valuenow={p.h} aria-valuemin="0" aria-valuemax={MOST.h} tabindex="0"
        title="Drag for another height. Double-click to fit what's in it" onpointerdown={(e) => stretch(e, false, true)} ondblclick={() => panels.set(id, { h: id === "time" ? 262 : 0 })} onkeydown={(e) => nudge(e, false)}></div>
      {#if p.at !== "bottom"}
        <!-- svelte-ignore a11y_no_static_element_interactions -->
        <div class="edge corner {side}" onpointerdown={(e) => stretch(e, true, true)} ondblclick={() => panels.set(id, { w: id === "look" || id === "past" ? 318 : 254, h: 0 })}><svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M12 5C12 9.5 9.5 12 5 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" /></svg></div>
      {/if}
      {#if sizing}<span class="tag {side}" aria-hidden="true">{Math.round(sizing.w)} × {Math.round(sizing.h)}</span>{/if}
    {/if}
  </aside>
{/if}

<style>
  .float { position: relative; flex: 0 1 auto; min-height: 110px; display: flex; flex-direction: column; background: var(--dialog); border-radius: 20px; box-shadow: 0 0 0 1px var(--line), var(--shadow); pointer-events: auto; animation: come 0.2s ease-out; max-width: 100%; }
  @keyframes come { from { opacity: 0; transform: translateY(8px) scale(0.985); } }
  .free { position: absolute; }
  .bottom { flex: 1; min-width: 0; }
  .held { z-index: 9; transform: rotate(2deg); box-shadow: 0 0 0 2px var(--accent), 0 40px 80px -10px rgb(0 0 0 / 0.8); opacity: 0.97; pointer-events: none; animation: none; max-width: none; }
  .sizing { animation: none; }
  .scroll { flex: 1 1 auto; min-height: 0; overflow: auto; border-radius: 20px; scrollbar-width: thin; scrollbar-color: var(--softer) transparent; overscroll-behavior: contain; }
  .float :global([data-grab]) { cursor: grab; touch-action: none; }

  .edge { position: absolute; touch-action: none; outline: none; z-index: 4; }
  .edge.across { top: 20px; bottom: 20px; width: 10px; cursor: ew-resize; }
  .across.right { right: -5px; } .across.left { left: -5px; }
  .edge.down { left: 22px; right: 22px; bottom: -5px; height: 10px; cursor: ns-resize; }
  .down.above { bottom: auto; top: -5px; }
  .edge.across::after, .edge.down::after { content: ""; position: absolute; border-radius: 9px; background: var(--accent); opacity: 0; transition: opacity 0.15s; }
  .across::after { top: 0; bottom: 0; left: 3px; width: 4px; }
  .down::after { left: 0; right: 0; top: 3px; height: 4px; }
  .edge:hover::after, .edge:focus-visible::after, .sizing .edge::after { opacity: 1; }
  .corner { width: 22px; height: 22px; bottom: 1px; color: var(--muted); display: grid; place-items: center; z-index: 5; }
  .corner.right { right: 1px; cursor: nwse-resize; } .corner.left { left: 1px; cursor: nesw-resize; }
  .corner.left svg { transform: scaleX(-1); }
  .corner:hover, .sizing .corner { color: var(--accent); }
  .tag { position: absolute; top: calc(100% + 10px); background: var(--accent); color: var(--accent-ink); font-size: 13px; font-weight: 700; padding: 3px 10px; border-radius: 9px; white-space: nowrap; z-index: 6; font-variant-numeric: tabular-nums; }
  .tag.right { right: 0; } .tag.left { left: 0; }
  .bottom .tag { top: auto; bottom: calc(100% + 10px); }

  .pill { flex: none; border: 0; display: inline-flex; align-items: center; gap: 9px; height: 46px; padding: 0 14px 0 9px; border-radius: 16px; background: var(--dialog); box-shadow: 0 0 0 1px var(--line), var(--shadow); color: var(--bright); font-weight: 600; pointer-events: auto; white-space: nowrap; animation: come 0.2s ease-out; }
  .pill:hover { background: var(--soft); }
  .pill > :global(svg) { width: 17px; height: 17px; color: var(--muted); }
  .pic { width: 30px; height: 30px; border-radius: 9px; background: var(--softer); display: grid; place-items: center; overflow: hidden; color: var(--steel); --second: var(--accent); }
  .pic :global(svg) { width: 20px; height: 20px; }

  .pull { position: relative; flex: none; height: 14px; z-index: 5; }
  .pull i { position: absolute; top: 9px; left: 50%; margin-left: -20px; width: 40px; height: 5px; border-radius: 5px; background: var(--softer); }
  .pull .btn { position: absolute; top: 18px; right: 14px; min-height: 44px; padding-inline: 20px; }
  @media (max-width: 860px) { .float { width: auto; max-width: none; border-radius: 26px 26px 0 0; flex: 1; animation: sheet 0.25s ease-out; } @keyframes sheet { from { transform: translateY(40%); } } .scroll { border-radius: 0; } .float :global([data-grab]) { padding-right: 96px !important; min-height: 48px; touch-action: auto; } }
</style>
