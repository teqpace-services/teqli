<script lang="ts">
  /** Teqli's own face. It watches the pointer, because everything made here can. */
  let el: SVGSVGElement;
  let x = $state(0), y = $state(0);
  function look(e: PointerEvent) {
    const r = el.getBoundingClientRect(), dx = e.clientX - r.left - r.width / 2, dy = e.clientY - r.top - r.height / 2, far = Math.hypot(dx, dy) || 1;
    const k = Math.min(1, far / 160) * 5;
    x = (dx / far) * k; y = (dy / far) * k;
  }
</script>

<svelte:window onpointermove={look} />
<svg bind:this={el} viewBox="0 0 100 100" aria-hidden="true">
  <path fill="var(--accent)" d="M50 6C76 4 95 22 94 50 93 78 74 95 48 94 22 93 5 76 6 49 7 23 25 8 50 6z" />
  <g class="eyes"><ellipse cx="34" cy="44" rx="12" ry="14" /><ellipse cx="66" cy="44" rx="12" ry="14" />
    <g transform="translate({x} {y})"><circle cx="34" cy="45" r="6" /><circle cx="66" cy="45" r="6" /></g></g>
</svg>

<style>
  svg { display: block; width: 40px; height: 40px; }
  ellipse { fill: #fff; }
  circle { fill: #1c1524; }
  .eyes { transform-origin: 50px 45px; animation: blink 5.5s infinite; }
  @keyframes blink { 0%, 94%, 100% { transform: none; } 97% { transform: scaleY(0.08); } }
</style>
