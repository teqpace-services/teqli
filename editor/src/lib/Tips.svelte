<script lang="ts">
  // Names for buttons that are only a picture. They come quickly, unlike the browser's own.
  let tip = $state<{ text: string; keys: string; x: number; y: number; up: boolean } | null>(null);
  let timer = 0, now: Element | null = null, warm = 0;

  function over(e: PointerEvent) {
    if (e.pointerType === "touch") return;
    const el = (e.target as Element).closest?.<HTMLElement>("[title], [data-tip]");
    if (el === now) return;
    leave();
    if (!el || el.tagName === "IFRAME") return;
    now = el;
    const given = el.getAttribute("title");
    if (given) { // keep the browser's own from showing as well
      if (!el.textContent?.trim() && !el.getAttribute("aria-label")) el.setAttribute("aria-label", given);
      el.dataset.tip = given;
      el.removeAttribute("title");
    }
    const [, text, keys = ""] = (el.dataset.tip ?? "").match(/^(.*?)(?: \(([^()]+)\))?$/) ?? [];
    if (!text) return;
    timer = window.setTimeout(() => {
      const r = el.getBoundingClientRect(), up = r.bottom + 44 > innerHeight;
      tip = { text, keys, x: Math.max(90, Math.min(innerWidth - 90, r.left + r.width / 2)), y: up ? r.top - 8 : r.bottom + 8, up };
    }, Date.now() - warm < 400 ? 40 : 420);
  }
  function leave() { clearTimeout(timer); if (tip) warm = Date.now(); tip = null; now = null; }
</script>

<svelte:document onpointerover={over} onpointerdown={leave} onkeydown={leave} onpointerleave={leave} />
{#if tip}<div class="tip" class:up={tip.up} aria-hidden="true" style:left="{tip.x}px" style:top="{tip.y}px">{tip.text}{#if tip.keys}<kbd>{tip.keys}</kbd>{/if}</div>{/if}

<style>
  .tip { position: fixed; z-index: 80; translate: -50% 0; max-width: 15rem; width: max-content; background: var(--on); color: var(--on-ink); font-size: 0.7812rem; font-weight: 600; line-height: 1.35; padding: 0.3125rem 0.625rem; border-radius: 0.625rem; pointer-events: none; box-shadow: var(--shadow); }
  .tip.up { translate: -50% -100%; }
  kbd { background: none; color: inherit; opacity: 0.65; margin-left: 0.25rem; }
</style>
