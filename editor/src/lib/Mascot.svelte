<script lang="ts">
  /** Teqli's living q, the same as brand/teqli-mark.svg. It watches the pointer, because everything made here can. */
  let el: SVGSVGElement;
  let x = $state(3.5), y = $state(-4);
  function look(e: PointerEvent) {
    const r = el.getBoundingClientRect(), dx = e.clientX - r.left - r.width * 0.45, dy = e.clientY - r.top - r.height * 0.32, far = Math.hypot(dx, dy) || 1;
    const k = Math.min(1, far / 160) * 5;
    x = (dx / far) * k; y = (dy / far) * k * 1.3;
  }
</script>

<svelte:window onpointermove={look} />
<svg bind:this={el} viewBox="4 5 92 127" aria-hidden="true">
  <path fill="var(--brand)" d="M47 5H82.5C91.5 5 96 9.5 96 18.5V118C96 127 91 132 82 132S68 127 68 118V89.5C62 92.5 55 94 47 94 21 94 4 76 4 49.5 4 23 21.5 5 47 5z" />
  <g class="eyes"><ellipse cx="29" cy="46" rx="13.2" ry="16" /><ellipse cx="60" cy="46" rx="13.2" ry="16" />
    <g transform="translate({x} {y})"><circle cx="29" cy="46" r="7.7" /><circle cx="60" cy="46" r="7.7" /></g></g>
</svg>

<style>
  svg { --brand: #ff7a5c; display: block; width: auto; height: 2.875rem; }
  ellipse { fill: #fff; }
  circle { fill: #1c1524; }
  .eyes { transform-origin: 2.75rem 2.875rem; animation: blink 5.5s infinite; }
  @keyframes blink { 0%, 94%, 100% { transform: none; } 97% { transform: scaleY(0.08); } }
  @media (prefers-reduced-motion: reduce) { .eyes { animation: none; } }
</style>
