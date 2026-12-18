<script lang="ts">
  import { onMount } from "svelte";
  import { restTransform, shapeSvg } from "../../../bindings/web/player.js";
  import { editor } from "./editor.svelte";
  import { boxOf, clone, createNode, find, type Look, type Rect, resized, snap, union, withParts } from "./model";

  let host: HTMLDivElement;
  let spaceHeld = $state(false);
  let panning = $state(false);
  let band = $state<Rect | null>(null); // a box being dragged out, on the board
  let guides = $state<{ x: number | null; y: number | null }>({ x: null, y: null });
  let drag: ((x: number, y: number, e: PointerEvent) => void) | null = null;
  let finish: (() => void) | null = null;

  const board = $derived(editor.doc.board);
  const HANDLES = [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]] as const;
  const CURSORS = ["nwse-resize", "ns-resize", "nesw-resize", "ew-resize"];

  let fitted = "";
  const view = () => `${editor.zoom} ${editor.pan.x} ${editor.pan.y}`;

  onMount(() => {
    // Keep the board fitted as the window changes, until someone zooms or pans.
    const seen = new ResizeObserver(() => { if (!fitted || fitted === view()) fit(); });
    seen.observe(host);
    // Svelte's wheel listeners are passive; this one has to stop the page zooming.
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = host.getBoundingClientRect();
      if (e.ctrlKey || e.metaKey) editor.zoomAt(e.clientX - r.left, e.clientY - r.top, Math.exp(-e.deltaY * 0.01));
      else editor.pan = { x: editor.pan.x - e.deltaX, y: editor.pan.y - e.deltaY };
    };
    host.addEventListener("wheel", wheel, { passive: false });
    return () => { seen.disconnect(); host.removeEventListener("wheel", wheel); };
  });

  export function fit() { editor.fit(host.clientWidth, host.clientHeight); fitted = view(); }
  export function zoomBy(k: number) { editor.zoomAt(host.clientWidth / 2, host.clientHeight / 2, k); }

  function point(e: PointerEvent): [number, number] {
    const r = host.getBoundingClientRect();
    return [(e.clientX - r.left - editor.pan.x) / editor.zoom, (e.clientY - r.top - editor.pan.y) / editor.zoom];
  }
  const rectFrom = (x0: number, y0: number, x: number, y: number): Rect =>
    ({ x: Math.min(x0, x), y: Math.min(y0, y), width: Math.abs(x - x0), height: Math.abs(y - y0) });

  function down(e: PointerEvent) {
    if (e.button > 1 || drag) return;
    (document.activeElement as HTMLElement | null)?.blur?.(); // commit any field being typed in
    host.setPointerCapture(e.pointerId);
    const [x0, y0] = point(e);
    if (e.button === 1 || spaceHeld) return startPan(e);
    if (editor.tool !== "select") return startDraw(x0, y0);
    const el = e.target as Element;
    const handle = el.closest<SVGElement>("[data-handle]")?.dataset.handle;
    if (handle === "rotate") return startRotate();
    if (handle) return startResize(+handle, x0, y0);
    const id = el.closest<SVGElement>("[data-id]")?.dataset.id;
    if (!id) return startBand(x0, y0, e.shiftKey);
    if (e.shiftKey) return editor.select([id], true);
    if (!editor.selection.includes(id)) editor.select([id]);
    startMove(x0, y0);
  }

  function startPan(e: PointerEvent) {
    const from = { x: editor.pan.x - e.clientX, y: editor.pan.y - e.clientY };
    panning = true;
    drag = (_x, _y, ev) => (editor.pan = { x: from.x + ev.clientX, y: from.y + ev.clientY });
    finish = () => (panning = false);
  }

  function startDraw(x0: number, y0: number) {
    const type = editor.tool as Exclude<typeof editor.tool, "select">;
    band = rectFrom(x0, y0, x0, y0);
    drag = (x, y, e) => {
      if (e.shiftKey) {
        const s = Math.max(Math.abs(x - x0), Math.abs(y - y0));
        x = x0 + Math.sign(x - x0) * s; y = y0 + Math.sign(y - y0) * s;
      }
      band = rectFrom(x0, y0, x, y);
    };
    finish = () => {
      let box = band!;
      if (box.width < 4 || box.height < 4) { // a click, not a drag: use a sensible size
        const [w, h] = type === "ellipse" ? [140, 140] : type === "rect" ? [160, 52] : [120, 36];
        box = { x: x0 - w / 2, y: y0 - h / 2, width: w, height: h };
      }
      const node = createNode(editor.doc, type, box);
      editor.change((d) => { d.nodes = [...(d.nodes ?? []), node]; });
      editor.select([node.id]);
      editor.tool = "select";
    };
  }

  function startBand(x0: number, y0: number, add: boolean) {
    const kept = add ? [...editor.selection] : [];
    editor.select(kept);
    drag = (x, y) => {
      band = rectFrom(x0, y0, x, y);
      const b = band;
      const hit = (editor.doc.nodes ?? []).filter((n) => {
        const o = boxOf(n);
        return o.x < b.x + b.width && o.x + o.width > b.x && o.y < b.y + b.height && o.y + o.height > b.y;
      });
      editor.select([...new Set([...kept, ...hit.map((n) => n.id)])]);
    };
  }

  function startMove(x0: number, y0: number) {
    const end = editor.gesture();
    const moving = withParts(editor.doc, editor.selection);
    const from = new Map(moving.map((n) => [n.id, { x: n.look.x, y: n.look.y }]));
    const start = union(editor.selected.map(boxOf))!;
    const others = [
      { x: 0, y: 0, width: board.width, height: board.height },
      ...(editor.doc.nodes ?? []).filter((n) => !from.has(n.id)).map(boxOf),
    ];
    let moved = false;
    drag = (x, y, e) => {
      let dx = x - x0, dy = y - y0;
      if (!moved && Math.hypot(dx, dy) * editor.zoom < 3) return;
      moved = true;
      if (e.shiftKey) Math.abs(dx) > Math.abs(dy) ? (dy = 0) : (dx = 0);
      dx = Math.round(dx); dy = Math.round(dy);
      if (!e.altKey) {
        const s = snap({ ...start, x: start.x + dx, y: start.y + dy }, others, 6 / editor.zoom);
        dx += s.dx; dy += s.dy;
        guides = { x: s.guideX, y: s.guideY };
      } else guides = { x: null, y: null };
      for (const n of moving) {
        const f = from.get(n.id)!;
        n.look.x = f.x + dx; n.look.y = f.y + dy;
      }
    };
    finish = () => { guides = { x: null, y: null }; end(); };
  }

  function startResize(i: number, x0: number, y0: number) {
    const node = editor.one;
    if (!node) return;
    const end = editor.gesture();
    const from = clone(node.look) as Look;
    const [hx, hy] = HANDLES[i];
    drag = (x, y, e) => Object.assign(node.look, resized(from, hx, hy, x - x0, y - y0, e.shiftKey));
    finish = end;
  }

  function startRotate() {
    const node = editor.one;
    if (!node) return;
    const end = editor.gesture();
    drag = (x, y, e) => {
      let deg = (Math.atan2(y - node.look.y, x - node.look.x) * 180) / Math.PI + 90;
      deg = e.shiftKey ? Math.round(deg / 15) * 15 : Math.round(deg);
      node.look.rotation = ((deg + 540) % 360) - 180;
    };
    finish = end;
  }

  const move = (e: PointerEvent) => drag?.(...point(e), e);
  function up() {
    const done = finish;
    drag = finish = null;
    done?.();
    band = null;
  }

  function typing(e: KeyboardEvent) {
    return (e.target as HTMLElement).closest?.("input, textarea, select, button");
  }
</script>

<svelte:window
  onkeydown={(e) => { if (e.code === "Space" && !typing(e) && !editor.playing) { e.preventDefault(); spaceHeld = true; } }}
  onkeyup={(e) => { if (e.code === "Space") spaceHeld = false; }}
  onblur={() => (spaceHeld = false)}
/>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
  class="stage" class:drawing={editor.tool !== "select"} class:hand={spaceHeld} class:panning
  bind:this={host} onpointerdown={down} onpointermove={move} onpointerup={up} onpointercancel={up}
  ondblclick={() => document.getElementById("node-text")?.focus()}
>
  <svg width="100%" height="100%" role="group" aria-label="Canvas">
    <g transform="translate({editor.pan.x} {editor.pan.y}) scale({editor.zoom})">
      <rect class="paper" width={board.width} height={board.height} fill={board.background ?? "#ffffff"} />
      {#each editor.doc.nodes ?? [] as n (n.id)}
        <g data-id={n.id} transform={restTransform(n)} opacity={n.look.opacity ?? 1}>
          <rect x={-n.look.width / 2} y={-n.look.height / 2} width={n.look.width} height={n.look.height} fill="transparent" />
          {@html shapeSvg(n)}
        </g>
      {/each}

      {#each editor.selected as n (n.id)}
        {@const z = editor.zoom}
        <g transform={restTransform(n)} class="marks">
          <rect x={-n.look.width / 2} y={-n.look.height / 2} width={n.look.width} height={n.look.height} stroke-width={1.5 / z} />
          {#if n.rig && find(editor.doc, n.rig.parent)}<circle r={3 / z} class="pin" />{/if}
          {#if editor.one}
            <line y1={-n.look.height / 2} y2={-n.look.height / 2 - 22 / z} stroke-width={1.5 / z} />
            <circle class="handle" data-handle="rotate" style:cursor="grab" cy={-n.look.height / 2 - 22 / z} r={5 / z} stroke-width={1.5 / z} />
            {#each HANDLES as [hx, hy], i}
              <rect class="handle" data-handle={i} style:cursor={CURSORS[(i + Math.round((n.look.rotation ?? 0) / 45) + 8) % 4]}
                x={(hx * n.look.width) / 2 - 4 / z} y={(hy * n.look.height) / 2 - 4 / z} width={8 / z} height={8 / z} stroke-width={1.5 / z} />
            {/each}
          {/if}
        </g>
      {/each}

      {#if guides.x !== null}<line class="guide" x1={guides.x} x2={guides.x} y1="0" y2={board.height} stroke-width={1 / editor.zoom} />{/if}
      {#if guides.y !== null}<line class="guide" y1={guides.y} y2={guides.y} x1="0" x2={board.width} stroke-width={1 / editor.zoom} />{/if}
      {#if band}<rect class="band" {...band} stroke-width={1 / editor.zoom} />{/if}
    </g>
  </svg>
</div>

<style>
  .stage { position: absolute; inset: 0; background: var(--stage); touch-action: none; overflow: hidden; }
  svg { display: block; user-select: none; -webkit-user-select: none; }
  .drawing { cursor: crosshair; }
  .drawing [data-id], .drawing .handle { pointer-events: none; }
  .hand { cursor: grab; }
  .panning { cursor: grabbing; }
  .paper { filter: drop-shadow(0 1px 3px rgb(1 27 51 / 0.18)); }
  .marks { fill: none; stroke: var(--focus); }
  .marks > rect:first-child { pointer-events: none; }
  .handle { fill: #fff; }
  .pin { fill: var(--focus); stroke: none; pointer-events: none; }
  .guide { stroke: var(--red); pointer-events: none; }
  .band { fill: rgb(23 105 194 / 0.1); stroke: var(--focus); pointer-events: none; }
</style>
