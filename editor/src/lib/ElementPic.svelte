<script lang="ts" module>
  let count = 0;
  // Words are measured when a picture is made: made again once the fonts have come, so they wrap as they really will.
  const fonts = $state({ came: 0 });
  if (typeof document !== "undefined" && document.fonts) {
    document.fonts.ready.then(() => fonts.came++);
    document.fonts.addEventListener("loadingdone", () => fonts.came++);
  }
</script>

<script lang="ts">
  import { documentSvg, themed } from "../../../bindings/web/player.js";
  import type { Kind } from "./element-kit";
  import { sample, type Shown } from "./element-samples";
  import type { Doc } from "./model";
  import type { Sheet } from "./style";

  /** An element in a style: still, or really living. `natural` keeps its real size. */
  interface Props { kind: Kind; sheet: Pick<Sheet, "style" | "tokens">; o?: Shown; live?: boolean; dark?: boolean; natural?: boolean; tell?: Record<string, number | boolean> }
  const { kind, sheet, o = {}, live = false, dark = false, natural = false, tell }: Props = $props();
  const me = `e${++count}-`;
  const doc = $derived.by(() => (fonts.came, sample(kind, sheet, o)));
  // Several are on the page at once, so inner names must not clash.
  const svg = $derived(live ? "" : documentSvg(themed(doc, dark ? "dark" : "light")).replace(/ id="/g, ` id="${me}`).replace(/url\(#/g, `url(#${me}`).replace(/href="#/g, `href="#${me}`));

  type Player = HTMLElement & { load(d: Doc): Promise<void>; setInput(id: string, v: number | boolean): void };
  function play(el: HTMLElement, now: { doc: Doc; dark: boolean; tell?: Record<string, number | boolean> }) {
    const p = document.createElement("teqli-player") as Player;
    let shown = "", ready: Promise<void> = Promise.resolve(), told: Record<string, unknown> = {};
    el.append(p);
    const put = ({ doc, dark, tell = {} }: typeof now) => {
      p.setAttribute("theme", dark ? "dark" : "light");
      const json = JSON.stringify(doc);
      if (json !== shown) { shown = json; told = {}; p.style.aspectRatio = `${doc.board.width} / ${doc.board.height}`; ready = p.load(JSON.parse(json)); }
      ready.then(() => { for (const [k, v] of Object.entries(tell)) if (told[k] !== v) { told[k] = v; p.setInput(`${kind.id}.${k}`, v); } });
    };
    put(now);
    return { update: put, destroy: () => p.remove() };
  }
</script>

{#if live}<div class="pic" class:natural style:--w="{doc.board.width}px" use:play={{ doc, dark, tell }}></div>
{:else}<div class="pic" class:natural style:--w="{doc.board.width}px" role="img" aria-label={[kind.name, o.look, o.state?.name].filter(Boolean).join(", ")}>{@html svg}</div>{/if}

<style>
  .pic { display: grid; place-items: center; width: 100%; height: 100%; min-width: 0; min-height: 0; } .pic > :global(svg) { max-width: 100%; max-height: 100%; width: 100%; height: 100%; display: block; } .pic > :global(teqli-player) { display: block; max-width: 100%; width: 100%; max-height: 100%; }
  .natural { width: var(--w); max-width: 100%; height: auto; } .natural > :global(svg) { height: auto; overflow: visible; }
</style>
