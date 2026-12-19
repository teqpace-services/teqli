<script lang="ts">
  import { editor } from "./editor.svelte";
  import Icon from "./Icon.svelte";

  /** `prop` is the look property, when the colour can follow a shared value. */
  interface Props { label: string; prop?: string; value?: string; optional?: boolean; start?: string; set: (v: string | undefined) => void }
  let { label, prop, value, optional = false, start = "#011B33", set }: Props = $props();

  function typed(e: Event & { currentTarget: HTMLInputElement }) {
    const m = e.currentTarget.value.trim().match(/^#?([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i);
    if (m) set(`#${m[1].length === 3 ? [...m[1]].map((c) => c + c).join("") : m[1]}`.toUpperCase());
    else e.currentTarget.value = value ?? "";
  }
  const tokens = $derived(prop ? (editor.doc.tokens ?? []).filter((t) => t.type === "color") : []);
  const follows = $derived(prop ? editor.following(prop) : undefined);
</script>

<div class="row">
  <span class="name">{label}</span>
  {#if value || !optional}
    <input class="swatch" type="color" aria-label="{label} colour" value={(value ?? "#000000").slice(0, 7).toLowerCase()} oninput={(e) => set(e.currentTarget.value.toUpperCase())} />
    <label class="field"><input aria-label="{label} hex code" value={value ?? ""} onchange={typed} spellcheck="false" /></label>
    {#if optional}<button class="btn icon" aria-label="Remove {label.toLowerCase()}" title="Remove" onclick={() => set(undefined)}><Icon name="trash" /></button>{/if}
  {:else}
    <button class="btn" onclick={() => set(start)}>Add {label.toLowerCase()}</button>
  {/if}
</div>
{#if tokens.length}
  <label class="field token"><span>Follows</span><select aria-label="{label} follows" value={follows ?? ""} onchange={(e) => editor.follow(prop!, e.currentTarget.value)}>
    <option value="">Nothing</option>{#each tokens as t (t.id)}<option value={t.id}>{t.name}</option>{/each}
  </select></label>
{/if}

<style>
  .name { width: 74px; flex: none; }
  .field { flex: 1; }
  .token { margin: 6px 0 8px 82px; }
  .swatch { width: 30px; height: 30px; padding: 0; border: 1px solid var(--line); border-radius: 6px; background: none; flex: none; overflow: hidden; }
  .swatch::-webkit-color-swatch-wrapper { padding: 0; }
  .swatch::-webkit-color-swatch { border: 0; }
</style>
