<script lang="ts">
  import { restTransform, shapeSvg } from "../../../bindings/web/player.js";
  import Icon, { type IconName } from "./Icon.svelte";
  import { type Doc, holds, type TeqNode, withParts } from "./model";

  /** A layer drawn small. `all` also draws what's in it and its words. */
  interface Props { doc: Doc; node: TeqNode; all?: boolean; size?: number }
  const { doc, node, all = false, size = 24 }: Props = $props();
  const kind = $derived<IconName | "">(node.component ? "component" : node.instance ? "instance" : node.type === "group" ? "group" : node.type === "frame" ? (node.layout ? "layout" : "frame") : node.type === "text" ? "text" : "");
  const heavy = $derived((doc.assets?.[node.look.image ?? ""]?.data.length ?? 0) > 400_000);

  // The same drawing is on the canvas, so its inner names must not clash.
  const own = (svg: string) => svg.replace(/ id="/g, ' id="t-').replace(/url\(#/g, "url(#t-").replace(/href="#/g, 'href="#t-');
  const art = $derived.by(() => {
    if (!all) return kind || heavy ? "" : own(shapeSvg({ ...node, look: { ...node.look, text: undefined, opacity: 1, shadow: undefined } } as TeqNode, doc));
    return withParts(doc, [node.id]).filter((n) => n.type !== "group" && n.look.opacity !== 0).map((n) => `<g transform="${restTransform(n)}">${own(shapeSvg(n, doc))}</g>`).join("");
  });
  const k = $derived(node.look), box = $derived(Math.max(k.width, k.height, 8) * (all ? 1.08 : 1.2));
</script>

{#if art}
  <svg class="art" class:all width={all ? undefined : size} height={size} viewBox={all ? `${k.x - k.width * 0.54} ${k.y - k.height * 0.54} ${k.width * 1.08} ${k.height * 1.08}` : `${-box / 2} ${-box / 2} ${box} ${box}`} aria-hidden="true">{@html art}</svg>
{:else}
  <span class="kind" class:made={node.component || node.instance} style:width="{size}px"><Icon name={kind || (holds(node) ? "group" : "image")} /></span>
{/if}

<style>
  .art { flex: none; border-radius: 6px; background: color-mix(in srgb, var(--steel) 38%, var(--panel)); display: block; }
  .all { background: none; width: 100%; }
  .kind { flex: none; display: grid; place-items: center; color: var(--steel); }
  .kind :global(svg) { width: 17px; height: 17px; }
  .made { color: var(--part); }
</style>
