<script lang="ts" module>
  import type { Unit, Way } from "./inspect";
  const KEY = "teqli.inspect";
  let start: { way: Way; unit: Unit } = { way: "css", unit: "px" };
  try { start = { ...start, ...JSON.parse(localStorage.getItem(KEY) ?? "{}") }; } catch { /* nothing was kept */ }
  const like = $state(start);
</script>

<script lang="ts">
  import { documentSvg } from "../../../bindings/web/player.js";
  import { editor } from "./editor.svelte";
  import Icon from "./Icon.svelte";
  import { layerCode, valuesOf, WAYS } from "./inspect";
  import { clear, copyWords, only, savePieces } from "./out";
  import Section from "./Section.svelte";
  import { why } from "./server";

  /** For whoever builds it: the picked layer's values and code, to copy. Changes nothing. */
  const n = $derived(editor.one), values = $derived(n ? valuesOf(editor.doc, n) : []), code = $derived(n ? layerCode(editor.doc, n, like.way, like.unit) : "");
  let copied = $state(""), timer = 0, busy = $state(false);
  $effect(() => { try { localStorage.setItem(KEY, JSON.stringify(like)); } catch { /* it just won't be remembered */ } });
  async function copy(text: string, id: string) {
    try { await copyWords(text); copied = id; clearTimeout(timer); timer = window.setTimeout(() => (copied = ""), 1500); } catch (e) { editor.say(why(e)); }
  }
  const alone = () => clear(only(editor.alone(), [n!.id]));
  async function save(kind: "svg" | "png") {
    if (busy || !n) return;
    busy = true;
    const name = n.name ?? "layer", doc = alone();
    try { await savePieces(kind === "svg" ? [{ name, doc, out: { kind } }] : [1, 2, 3].map((size) => ({ name, doc, out: { kind, size, end: size === 1 ? "" : `@${size}x` } })), name); } catch (e) { editor.say(why(e)); } finally { busy = false; }
  }
</script>

{#if n}
  <div class="what"><b>{n.name ?? n.type}</b><small>Press a value to copy it. Hold Alt and point at another layer for the gap between them.</small></div>
  {#each values as part (part.title)}
    <Section title={part.title} id="inspect-{part.title}">
      {#each part.list as v (v.label)}{@const id = `${part.title} ${v.label}`}
        <button class="value" aria-label="Copy {v.label}: {v.value}" onclick={() => copy(v.value, id)}>
          <span>{v.label}</span><b>{#if v.color}<i style:background={v.color}></i>{/if}{copied === id ? "Copied" : v.value}</b>{#if v.token}<em>{v.token}</em>{/if}
        </button>
      {/each}
    </Section>
  {/each}
  <Section title="Code" id="inspect-code">
    {#snippet actions()}<button class="btn icon" aria-label="Copy the code" title="Copy the code" onclick={() => copy(code, "code")}><Icon name={copied === "code" ? "check" : "copy"} /></button>{/snippet}
    <div class="ways"><label class="field"><select aria-label="Code for" bind:value={like.way}>{#each WAYS as [id, name]}<option value={id}>{name}</option>{/each}</select></label>
      {#if like.way === "css"}<label class="field"><select aria-label="Sizes in" bind:value={like.unit}><option value="px">px</option><option value="rem">rem</option></select></label>{/if}</div>
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <pre tabindex="0" aria-label="Code for this layer"><code>{code}</code></pre>
  </Section>
  <Section title="Save it" id="inspect-save">
    <div class="saves"><button class="btn" disabled={busy} onclick={() => save("svg")}>SVG</button><button class="btn" disabled={busy} onclick={() => save("png")}>PNG, 1× to 3×</button><button class="btn" onclick={() => copy(documentSvg(alone()), "svg")}>{copied === "svg" ? "Copied" : "Copy SVG"}</button></div>
  </Section>
{:else}
  <p class="none">{editor.selection.length ? "Pick one layer at a time to see its values and code." : "Pick a layer to see its size, colours, words and code."}</p>
{/if}

<style>
  .what { display: grid; gap: 0.25rem; padding: 0.75rem 1rem 0.25rem; } .what b { font-size: 0.9375rem; overflow-wrap: anywhere; } small, .none { color: var(--muted); line-height: 1.45; } .none { padding: 0.75rem 1rem; margin: 0; }
  .value { display: grid; grid-template-columns: minmax(0, 5.5rem) minmax(0, 1fr); align-items: center; gap: 0 0.5rem; width: calc(100% + 1rem); margin: 0 -0.5rem; padding: 0.3125rem 0.5rem; border: 0; border-radius: 0.625rem; background: none; text-align: left; font: inherit; color: var(--bright); } .value:hover { background: var(--soft); }
  .value span { color: var(--muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .value b { grid-column: 2; font-weight: 600; overflow-wrap: anywhere; display: -webkit-box; -webkit-line-clamp: 3; line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; } .value i { display: inline-block; vertical-align: -0.1875rem; margin-right: 0.375rem; width: 1rem; height: 1rem; border-radius: 50%; box-shadow: inset 0 0 0 1px rgb(20 8 26 / 0.18); } .value em { grid-column: 2; font-style: normal; font-size: 0.6875rem; color: var(--mark); font-weight: 600; }
  .ways, .saves { display: flex; flex-wrap: wrap; gap: 0.375rem; margin-bottom: 0.5rem; }
  pre { background: #140e1b; color: #e9dfe8; border-radius: 0.875rem; padding: 0.75rem; margin: 0; overflow: auto; max-height: 20rem; font-size: 0.6875rem; line-height: 1.55; tab-size: 2; user-select: text; }
</style>
