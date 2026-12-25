<script lang="ts">
  import { onMount } from "svelte";
  import Dialog from "./Dialog.svelte";
  import { editor } from "./editor.svelte";
  import Icon from "./Icon.svelte";
  import { loadPicture, pictureFrom } from "./media";
  import { dress, small, Subject } from "./subject";

  /** Cut somebody or something out of a photo. It has a first go by itself; strokes put right what it got wrong. */
  const { id, close }: { id: string; close: () => void } = $props();
  const SIDE = 440;
  let shown = $state<HTMLCanvasElement>(), way = $state<1 | 2>(1), size = $state(18), ready = $state(false), strokes = $state.raw<{ mark: Uint8Array; on: Uint8Array }[]>([]), busy = $state(false), wide = $state(1), high = $state(1), failed = $state("");
  let big: HTMLCanvasElement, pixels: ImageData, subject: Subject, on = new Uint8Array(0), mark = new Uint8Array(0), fresh = new Uint8Array(0), veil: HTMLCanvasElement, name = "";
  let ring = $state<{ x: number; y: number } | null>(null);

  onMount(async () => {
    try {
      const got = await loadPicture(editor.pictureOf(id)!);
      big = got.canvas; name = got.name;
      const k = Math.min(1, SIDE / Math.max(big.width, big.height));
      wide = Math.max(8, Math.round(big.width * k)); high = Math.max(8, Math.round(big.height * k));
      const c = document.createElement("canvas"); c.width = wide; c.height = high;
      const pen = c.getContext("2d", { willReadFrequently: true })!; pen.imageSmoothingQuality = "high"; pen.drawImage(big, 0, 0, wide, high);
      pixels = pen.getImageData(0, 0, wide, high); veil = document.createElement("canvas"); veil.width = wide; veil.height = high;
      mark = new Uint8Array(wide * high);
      await new Promise((r) => setTimeout(r, 30)); // the window shows first
      subject = new Subject(small(pixels.data, wide, high));
      ready = true; on = subject.find() as typeof on; draw();
    } catch { failed = "This picture couldn't be read."; }
  });
  /** The subject as it is, and what goes behind a veil. */
  function draw() {
    if (!shown || !big) return;
    shown.width = Math.min(big.width, 1200); shown.height = Math.round((shown.width * big.height) / big.width);
    const pen = shown.getContext("2d")!, v = new ImageData(wide, high);
    pen.drawImage(big, 0, 0, shown.width, shown.height);
    for (let i = 0; i < on.length; i++) { const m = mark[i], o = i * 4, stripe = ((i % wide) + ((i / wide) | 0)) % 8 < 4; if (m) v.data.set(m === 1 ? [46, 190, 130, 150] : [255, 90, 70, 190], o); else if (!on[i]) v.data.set(stripe ? [240, 230, 238, 222] : [228, 214, 226, 222], o); }
    veil.getContext("2d")!.putImageData(v, 0, 0);
    pen.imageSmoothingEnabled = true; pen.drawImage(veil, 0, 0, shown.width, shown.height);
  }
  const at = (e: PointerEvent) => { const r = shown!.getBoundingClientRect(); return { x: ((e.clientX - r.left) / r.width) * wide, y: ((e.clientY - r.top) / r.height) * high }; };
  let last: { x: number; y: number } | null = null;
  function dab(to: { x: number; y: number }) {
    const r = (size / 2) * (Math.max(wide, high) / SIDE), from = last ?? to, steps = Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / Math.max(1, r / 2)) || 1;
    for (let s = 0; s <= steps; s++) { const cx = from.x + ((to.x - from.x) * s) / steps, cy = from.y + ((to.y - from.y) * s) / steps; for (let y = Math.max(0, Math.ceil(cy - r)); y <= Math.min(high - 1, cy + r); y++) for (let x = Math.max(0, Math.ceil(cx - r)); x <= Math.min(wide - 1, cx + r); x++) if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r) mark[y * wide + x] = fresh[y * wide + x] = way; }
    last = to; draw();
  }
  function down(e: PointerEvent) { if (!ready || e.button) return; e.preventDefault(); shown!.setPointerCapture(e.pointerId); strokes = [...strokes.slice(-30), { mark: mark.slice(), on }]; last = null; fresh = new Uint8Array(mark.length); dab(at(e)); }
  function move(e: PointerEvent) { const p = at(e); ring = e.pointerType === "touch" ? null : p; if (last) dab(p); }
  function up() { if (!last) return; last = null; on = subject.find(mark, on, fresh) as typeof on; draw(); }
  function back() { const was = strokes.at(-1); if (!was) return; mark = was.mark.slice(); on = was.on as typeof on; strokes = strokes.slice(0, -1); draw(); }
  async function done() {
    busy = true;
    await new Promise((r) => setTimeout(r, 30));
    const pen = big.getContext("2d", { willReadFrequently: true })!, all = pen.getImageData(0, 0, big.width, big.height);
    dress(all.data, big.width, big.height, pixels.data, on, wide, high);
    pen.putImageData(all, 0, 0);
    editor.newPicture(id, pictureFrom(big, name));
    close(); editor.gone("Cut out.");
  }
</script>

<Dialog title="Cut out the subject" {close} width={720}>
  <p class="hint">{failed || (ready ? "Paint over anything it got wrong. A short stroke is enough." : "Looking for the subject…")}</p>
  <div class="tools">
    <div class="switch" role="radiogroup" aria-label="The brush">
      <button role="radio" aria-checked={way === 1} onclick={() => (way = 1)}><Icon name="plus" />Keep this</button><button role="radio" aria-checked={way === 2} onclick={() => (way = 2)}><Icon name="minus" />Take away</button>
    </div>
    <label class="row"><span>Brush</span><input type="range" min="6" max="60" aria-label="Brush size" bind:value={size} /></label>
    <button class="btn" disabled={!strokes.length} onclick={back}><Icon name="undo" />Undo</button>
  </div>
  <div class="pic" class:wait={!ready}>
    <canvas bind:this={shown} aria-label="The photo. What is striped will be taken away." onpointerdown={down} onpointermove={move} onpointerup={up} onpointercancel={up} onpointerleave={() => (ring = null)}></canvas>
    {#if ring && ready}<i style:left="{(ring.x / wide) * 100}%" style:top="{(ring.y / high) * 100}%" style:width="{(size / SIDE) * (Math.max(wide, high) / wide) * 100}%" class:away={way === 2}></i>{/if}
  </div>
  <div class="row end"><button class="btn main" disabled={!ready || busy} onclick={done}>{busy ? "Cutting out…" : "Cut it out"}</button></div>
</Dialog>

<style>
  .hint { margin: 0 0 0.75rem; }
  .tools { display: flex; flex-wrap: wrap; align-items: center; gap: 0.75rem; margin-bottom: 0.75rem; } .tools .row { flex: 1; min-width: 9rem; gap: 0.625rem; } .tools input { flex: 1; min-width: 0; } .tools .btn { display: flex; align-items: center; gap: 0.375rem; } .tools :global(svg) { width: 1.0625rem; height: 1.0625rem; }
  .switch { display: flex; padding: 0.25rem; border-radius: 2rem; background: var(--soft); } .switch button { display: flex; align-items: center; gap: 0.375rem; border: 0; background: none; border-radius: 2rem; min-height: 2.125rem; padding: 0 0.875rem; font-weight: 600; } .switch [aria-checked="true"] { background: var(--on); color: var(--on-ink); }
  .pic { position: relative; width: fit-content; max-width: 100%; margin: 0 auto; border-radius: 1rem; overflow: hidden; background: var(--soft); display: grid; } .wait { min-width: 14rem; min-height: 14rem; }
  canvas { display: block; max-width: 100%; max-height: min(56vh, 34rem); touch-action: none; cursor: crosshair; }
  i { position: absolute; aspect-ratio: 1; translate: -50% -50%; border-radius: 50%; border: 2px solid #fff; box-shadow: 0 0 0 1.5px #1f8a60; pointer-events: none; } .away { box-shadow: 0 0 0 1.5px #d8412f; }
  .end { justify-content: flex-end; margin-top: 1rem; }
</style>
