<script lang="ts">
  import { editor } from "./editor.svelte";
  import type { Grid } from "./model";
  import NumberField from "./NumberField.svelte";

  /** Columns and rows to line things up with. They are only seen here, never in what is made. */
  let { grid, set }: { grid?: Grid; set: (g?: Grid) => void } = $props();
  const patch = (p: Partial<Grid>) => { const next = { ...grid!, ...p }; if (!next.rows) delete next.rows; set(next); };
</script>

<label class="row gap"><input type="checkbox" checked={!!grid} onchange={(e) => { set(e.currentTarget.checked ? { columns: 4, gap: 16, margin: 16 } : undefined); editor.aids = true; }} /> Columns to line up with</label>
{#if grid}
  <div class="grid2 gap">
    <NumberField label="Columns" min={0} max={48} value={grid.columns} set={(v) => patch({ columns: Math.round(v) })} />
    <NumberField label="Rows" min={0} max={48} value={grid.rows ?? 0} set={(v) => patch({ rows: Math.round(v) })} />
    <NumberField label="Gap" name="Gap between columns" min={0} value={grid.gap} set={(gap) => patch({ gap })} />
    <NumberField label="Edge" name="Space at the edge" min={0} value={grid.margin} set={(margin) => patch({ margin })} />
  </div>
{/if}

<style>.gap { margin-top: 0.5rem; }</style>
