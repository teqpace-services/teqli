<script lang="ts">
  import type { Prop, Props } from "./element-kit";
  import Icon from "./Icon.svelte";
  import IconPick from "./IconPick.svelte";

  /** What an element can be told, as fields. The first words answer to "write". */
  interface Given { props: Prop[]; now: Props; set: (patch: Props) => void; picture?: () => void; screens?: string[][] }
  const { props, now, set, picture, screens = [] }: Given = $props();
  const shown = $derived(props.filter((p) => (!p.when || p.when(now)) && (p.type !== "picture" || picture) && (p.type !== "screen" || screens.length)));
  const first = $derived(shown.find((p) => p.type === "words" || p.type === "long")?.id);
</script>

<div class="props">
  {#each shown as p (p.id)}
    {#if p.under}<h3>{p.under}</h3>{/if}
    {#if p.type === "words"}<label class="field"><span>{p.name}</span><input id={p.id === first ? "node-text" : undefined} aria-label={p.name} placeholder={p.hint} value={String(now[p.id] ?? "")} oninput={(e) => set({ [p.id]: e.currentTarget.value })} /></label>
    {:else if p.type === "long"}<label class="field long"><span>{p.name}</span><textarea id={p.id === first ? "node-text" : undefined} rows="2" aria-label={p.name} placeholder={p.hint} value={String(now[p.id] ?? "")} oninput={(e) => set({ [p.id]: e.currentTarget.value })}></textarea></label>
    {:else if p.type === "on"}<label class="turn"><span>{p.name}</span><input type="checkbox" role="switch" checked={now[p.id] === true} onchange={(e) => set({ [p.id]: e.currentTarget.checked })} /></label>
    {:else if p.type === "icon"}<IconPick label={p.name} value={String(now[p.id] ?? "")} set={(v) => set({ [p.id]: v })} />
    {:else if p.type === "range"}<label class="field"><span>{p.name}</span><input type="range" min="0" max="1" step="0.01" aria-label={p.name} value={Number(now[p.id] ?? 0)} oninput={(e) => set({ [p.id]: e.currentTarget.valueAsNumber })} /><output>{Math.round(Number(now[p.id] ?? 0) * 100)}%</output></label>
    {:else if p.type === "picture"}<div class="pic"><button class="btn" onclick={picture}><Icon name="image" />{now[p.id] ? "Change the picture" : "Use a picture"}</button>{#if now[p.id]}<button class="tiny" aria-label="Take the picture away" title="Take the picture away" onclick={() => set({ [p.id]: "" })}><Icon name="trash" /></button>{/if}</div>
    {:else if p.type === "screen"}<label class="field"><span>{p.name}</span><select aria-label="{p.name} a screen" value={String(now[p.id] ?? "")} onchange={(e) => set({ [p.id]: e.currentTarget.value })}><option value="">Nothing</option>{#each screens as [id, name]}<option value={id}>{name}</option>{/each}</select></label>
    {:else if p.options}
      {#if p.options.length <= 4 && p.options.reduce((s, [, n]) => s + n.length, 0) < 30}
        <div class="one"><span>{p.name}</span><div class="seg" role="group" aria-label={p.name}>{#each p.options as [v, name]}<button aria-pressed={String(now[p.id] ?? "") === v} onclick={() => set({ [p.id]: v })}>{name}</button>{/each}</div></div>
      {:else}<label class="field"><span>{p.name}</span><select aria-label={p.name} value={String(now[p.id] ?? "")} onchange={(e) => set({ [p.id]: e.currentTarget.value })}>{#each p.options as [v, name]}<option value={v}>{name}</option>{/each}</select></label>{/if}
    {/if}
  {/each}
</div>

<style>
  .props { display: grid; gap: 0.5rem; } h3 { font-size: 0.8438rem; margin: 0.5rem 0 0; } .long { align-items: flex-start; } .long span { padding-top: 0.5rem; } textarea { flex: 1; min-width: 0; border: 0; background: none; box-shadow: none !important; resize: vertical; padding: 0.4375rem 0; color: var(--bright); font: inherit; } textarea:focus { outline: none; }
  .one { display: grid; gap: 0.3125rem; } .one > span { color: var(--muted); font-size: 0.8125rem; } .pic { display: flex; gap: 0.375rem; } .pic .btn { flex: 1; display: flex; align-items: center; justify-content: center; gap: 0.5rem; } .pic :global(svg) { width: 1.125rem; height: 1.125rem; } output { font-size: 0.8125rem; min-width: 2.375rem; text-align: right; }
</style>
