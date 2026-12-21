<script lang="ts">
  import { onMount } from "svelte";
  import Icon from "./Icon.svelte";
  import { loadTeqons } from "./teqons";

  /** One of the Teqons, or none. */
  const { label, value, set, none = true }: { label: string; value: string; set: (name: string) => void; none?: boolean } = $props();
  let lib = $state.raw<Awaited<ReturnType<typeof loadTeqons>> | null>(null), open = $state(false), search = $state("");
  onMount(() => { loadTeqons().then((l) => (lib = l), () => {}); });
  const USUAL = ["heart", "star", "check", "plus", "arrow-right", "search", "home", "user", "calendar", "bell", "leaf", "gift", "cart", "location", "chat", "mail", "phone", "camera", "lock", "settings", "wallet", "clock", "bookmark", "trash"];
  const found = $derived.by(() => {
    if (!lib) return [];
    const words = search.toLowerCase().split(/[\s-]+/).filter(Boolean);
    if (!words.length) return [...new Set([...(value ? [value] : []), ...USUAL.filter((n) => lib!.icons[n]), ...lib.names.slice(0, 40)])].slice(0, 35);
    return lib.names.filter((n) => words.every((w) => n.includes(w))).sort((a, b) => +b.startsWith(words[0]) - +a.startsWith(words[0]) || a.length - b.length).slice(0, 35);
  });
  const art = (name: string) => lib!.renderTeqon(lib!.icons[name], { style: "line", weight: "regular", corners: "round", tile: false, primary: "currentColor", secondary: "currentColor", size: 20 });
</script>

<div class="pick">
  <button class="field now" aria-expanded={open} aria-label="{label}: {value.replace(/-/g, ' ') || 'none'}" onclick={() => (open = !open)}><span>{label}</span><b>{value.replace(/-/g, " ") || "None"}</b>{#if lib && lib.icons[value]}<i>{@html art(value)}</i>{/if}<Icon name="caret" /></button>
  {#if open}
    <div class="tray"><label class="field"><Icon name="search" /><input type="search" aria-label="Search icons" placeholder="Search icons" bind:value={search} /></label>
      <div class="all">{#if none && !search}<button class="none" class:on={!value} title="No icon" aria-label="No icon" onclick={() => { set(""); open = false; }}><Icon name="close" /></button>{/if}
        {#each found as name (name)}<button class:on={name === value} title={name.replace(/-/g, " ")} aria-label={name.replace(/-/g, " ")} onclick={() => { set(name); open = false; search = ""; }}>{@html art(name)}</button>{/each}</div>
      {#if lib && !found.length}<p class="hint">No icon is called that.</p>{/if}</div>
  {/if}
</div>

<style>
  .now { width: 100%; text-align: left; border: 0; color: var(--bright); } .now b { flex: 1; font-weight: 400; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .now b::first-letter { text-transform: uppercase; } .now i { display: grid; } .now :global(svg) { width: 1.1875rem; height: 1.1875rem; flex: none; }
  .tray { display: grid; gap: 0.5rem; margin-top: 0.375rem; padding: 0.5rem; border-radius: 0.875rem; background: var(--soft); } .tray .field :global(svg) { width: 1.0625rem; color: var(--muted); }
  .all { display: grid; grid-template-columns: repeat(auto-fill, minmax(2.125rem, 1fr)); gap: 0.25rem; max-height: 11.875rem; overflow: auto; } .all button { aspect-ratio: 1; min-height: 2.125rem; border: 0; background: none; border-radius: 0.625rem; display: grid; place-items: center; padding: 0; color: var(--text); } .all button:hover { background: var(--softer); } .all .on { background: var(--accent); color: var(--accent-ink); } .all :global(svg) { width: 1.25rem; height: 1.25rem; }
  @media (max-width: 860px) { .all { grid-template-columns: repeat(auto-fill, minmax(2.75rem, 1fr)); } }
</style>
