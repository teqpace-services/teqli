<script lang="ts" module>
  import { ART } from "./icon-art";
  export type IconName = keyof typeof ART;
</script>

<script lang="ts">
  /** One of Teqpace's own Teqons. `two` gives it its coral accent, for menus and bigger places. */
  let { name, two = false }: { name: IconName; two?: boolean } = $props();
</script>

<svg viewBox="-1 -1 26 26" fill="none" aria-hidden="true" class:two>{@html ART[name]}</svg>

<style>
  .two { --second: var(--accent); }
</style>
