<script lang="ts">
  import { editor } from "./editor.svelte";
  import { answer, page, type Plugin } from "./plugins";

  const { plugin, close }: { plugin: Plugin; close: () => void } = $props();
  let frame = $state<HTMLIFrameElement>();
  let at = $state({ x: 0, y: 0 });
  const tell = (m: object) => frame?.contentWindow?.postMessage(m, "*");
  function onmessage(e: MessageEvent) {
    if (e.source !== frame?.contentWindow || typeof e.data?.teqli !== "number") return;
    const { teqli, name, args } = e.data;
    try { tell({ teqli, value: JSON.parse(JSON.stringify(answer(String(name), Array.isArray(args) ? args : [], close) ?? null)) }); }
    catch (x) { tell({ teqli, error: x instanceof Error ? x.message : String(x) }); }
  }
  $effect(() => { tell({ event: "select", value: [...editor.selection] }); });
  function drag(e: PointerEvent) {
    const bar = e.currentTarget as HTMLElement, x = e.clientX - at.x, y = e.clientY - at.y;
    if ((e.target as Element).closest("button")) return;
    bar.setPointerCapture(e.pointerId);
    bar.onpointermove = (m) => (at = { x: m.clientX - x, y: m.clientY - y });
    bar.onpointerup = bar.onpointercancel = () => (bar.onpointermove = null);
  }
</script>

<svelte:window {onmessage} />
<section class="box" aria-label={plugin.name} style="translate:{at.x}px {at.y}px">
  <header role="presentation" onpointerdown={drag}><b>{plugin.name}</b><button class="btn" onclick={close}>Close</button></header>
  <iframe bind:this={frame} title={plugin.name} sandbox="allow-scripts" srcdoc={page(plugin)}></iframe>
</section>

<style>
  .box { position: fixed; right: 21rem; top: 5.625rem; width: 18.75rem; background: var(--dialog); border-radius: 1.375rem; box-shadow: 0 0 0 1px var(--line), var(--shadow); overflow: hidden; z-index: 6; }
  header { display: flex; justify-content: space-between; align-items: center; padding: 0.625rem 0.625rem 0.625rem 1.125rem; border-bottom: 1px solid var(--line); cursor: move; touch-action: none; }
  iframe { display: block; border: 0; background: #fff; width: 100%; height: 18.75rem; }
  @media (max-width: 860px) { .box { right: 0.5rem; } }
</style>
