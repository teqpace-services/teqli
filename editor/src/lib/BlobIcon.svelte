<script lang="ts">
  import { RAIL } from "./icon-art";
  /** A two-tone Teqon on a soft blob. */
  const { name, size = 36 }: { name: keyof typeof RAIL; size?: number } = $props();
</script>

<svg viewBox="0 0 100 100" aria-hidden="true" style:width="{size / 16}rem" style:height="{size / 16}rem">
  <path class="blob" d="M50 5C75 3 95 22 93 48 91 75 72 95 46 93 21 91 5 72 7 48 9 23 27 7 50 5z" />
  <g class="art" transform="translate(19 19) scale(2.58)">{@html RAIL[name]}</g>
</svg>

<style>
  svg { display: block; flex: none; }
  .blob { fill: var(--blob); }
  .art { color: var(--steel); }
</style>
