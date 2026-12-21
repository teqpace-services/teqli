<script lang="ts">
  import { documentSvg } from "../../../bindings/web/player.js";
  import { settle } from "./compose";
  import type { Doc } from "./model";
  import { screenCount, screenOf } from "./project";

  /** A project's picture: its one design, or its first few screens standing side by side. Drawn when it comes into view. */
  const { key, make }: { key: string; make: () => Promise<Doc | null> } = $props();
  let box: HTMLElement;
  let seen = $state(false), art = $state.raw<{ src: string; tall: boolean }[]>([]), paper = $state("");

  $effect(() => {
    const eye = new IntersectionObserver(([e]) => { if (e.isIntersecting) { seen = true; eye.disconnect(); } }, { rootMargin: "300px" });
    eye.observe(box);
    return () => eye.disconnect();
  });
  $effect(() => {
    void key;
    if (!seen) return;
    let old = false;
    make().then((file) => {
      if (!file || old) return;
      art = Array.from({ length: Math.min(4, screenCount(file)) }, (_, i) => screenOf(file, i)!).map((doc) => {
        settle(doc);
        return { src: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(documentSvg(doc))}`, tall: doc.board.height > doc.board.width };
      });
      paper = file.board.background ?? "";
    }).catch(() => {});
    return () => { old = true; };
  });
</script>

<span class="cover" class:many={art.length > 1} bind:this={box} style:--paper={paper || undefined}>
  {#each art as a}<img alt="" src={a.src} class:tall={a.tall} />{/each}
</span>

<style>
  .cover { display: grid; place-items: center; height: 100%; overflow: hidden; background: var(--paper, var(--soft)); }
  img { display: block; width: 100%; height: 100%; object-fit: contain; min-width: 0; min-height: 0; }
  .many { display: flex; align-items: flex-start; gap: 6%; padding: 8% 0 0 7%; background: color-mix(in srgb, var(--paper, var(--soft)) 82%, #7b5a86); }
  .many img { flex: none; width: 62%; height: auto; border-radius: 0.4375rem; box-shadow: 0 0.5rem 1.375rem -0.5rem rgb(20 8 28 / 0.4); }
  .many .tall { width: 34%; }
</style>
