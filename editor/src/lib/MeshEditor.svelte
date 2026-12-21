<script lang="ts">
  import ColorField from "./ColorField.svelte";
  import { editor } from "./editor.svelte";
  import type { Mesh, TeqNode } from "./model";

  const { node }: { node: TeqNode } = $props();
  let at = $state(0);
  const points = $derived(node.look.mesh!.points), i = $derived(Math.min(at, points.length - 1)), asset = $derived(editor.doc.assets?.[node.look.image ?? ""]);
  const put = (next: Mesh["points"]) => editor.setMesh(node.id, { points: next });
  const set = (j: number, patch: Partial<Mesh["points"][0]>) => put(points.map((p, k) => (k === j ? { ...p, ...patch } : { ...p })));
  const unit = (v: number) => +Math.min(1, Math.max(0, v)).toFixed(3);
  function drag(e: PointerEvent, j: number) {
    at = j;
    const pad = (e.currentTarget as HTMLElement).parentElement!, dot = e.currentTarget as HTMLElement;
    dot.setPointerCapture(e.pointerId);
    const move = (m: PointerEvent) => { const b = pad.getBoundingClientRect(); set(j, { x: unit((m.clientX - b.x) / b.width), y: unit((m.clientY - b.y) / b.height) }); };
    const end = () => { dot.removeEventListener("pointermove", move); dot.removeEventListener("pointerup", end); dot.removeEventListener("pointercancel", end); };
    dot.addEventListener("pointermove", move); dot.addEventListener("pointerup", end); dot.addEventListener("pointercancel", end);
  }
  function keys(e: KeyboardEvent, j: number) {
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!d) return;
    e.preventDefault(); e.stopPropagation(); at = j;
    set(j, { x: unit(points[j].x + d[0] * 0.02), y: unit(points[j].y + d[1] * 0.02) });
  }
</script>

<div class="pad" style="aspect-ratio:{Math.min(2.4, Math.max(0.8, node.look.width / node.look.height))};background-image:url(data:{asset?.type};base64,{asset?.data})">
  {#each points as p, j}<button class="dot" class:on={j === i} aria-label="Colour {j + 1}, drag to move" style="left:{p.x * 100}%;top:{p.y * 100}%;background:{/^#[0-9a-f]{6}$/i.test(p.color) ? p.color : "#000"}" onpointerdown={(e) => drag(e, j)} onfocus={() => (at = j)} onkeydown={(e) => keys(e, j)}></button>{/each}
</div>
<ColorField label="Colour {i + 1}" value={points[i].color} solid set={(color) => color && set(i, { color: color.slice(0, 7) })} />
<div class="row"><button class="btn" disabled={points.length >= 12} onclick={() => { put([...points, { x: 0.5, y: 0.3, color: points[i].color }]); at = points.length; }}>Add colour</button>
  <button class="btn" disabled={points.length <= 2} onclick={() => put(points.filter((_, j) => j !== i))}>Remove colour</button></div>

<style>
  .pad { position: relative; border-radius: 1rem; background-size: 100% 100%; margin: 0.25rem 0.5rem 0.75rem; touch-action: none; }
  .dot { position: absolute; width: 1.125rem; height: 1.125rem; margin: -0.5625rem; padding: 0; border-radius: 50%; border: 2px solid #fff; box-shadow: 0 0 0 1px rgb(0 0 0 / 0.35); cursor: grab; }
  .dot.on { width: 1.5rem; height: 1.5rem; margin: -0.75rem; box-shadow: 0 0 0 2px var(--mark); z-index: 1; }
</style>
