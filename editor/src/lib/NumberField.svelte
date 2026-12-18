<script lang="ts">
  interface Props { label: string; value: number; name?: string; min?: number; max?: number; step?: number; set: (v: number) => void }
  let { label, value, name = label, min = -100000, max = 100000, step = 1, set }: Props = $props();
  const shown = $derived(Math.round(value * 100) / 100);

  function commit(e: Event & { currentTarget: HTMLInputElement }) {
    const v = e.currentTarget.valueAsNumber;
    if (Number.isFinite(v)) set(Math.min(max, Math.max(min, v)));
    else e.currentTarget.value = String(shown);
  }
</script>

<label class="field"><span>{label}</span><input type="number" aria-label={name} value={shown} {min} {max} {step} onchange={commit} /></label>
