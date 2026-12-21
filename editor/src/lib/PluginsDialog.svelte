<script lang="ts">
  import { onMount } from "svelte";
  import Dialog from "./Dialog.svelte";
  import { editor } from "./editor.svelte";
  import { desktop, pickFiles } from "./files";
  import circle from "../../../plugins/circle.html?raw";
  import contrast from "../../../plugins/contrast.html?raw";
  import words from "../../../plugins/words.html?raw";
  import { loadPlugins, type Plugin, readPlugin, savePlugins } from "./plugins";

  const { close, run }: { close: () => void; run: (p: Plugin) => void } = $props();
  const OURS = [circle, contrast, words].map(readPlugin), GUIDE = "https://teqli.teqpace.com/docs/plugins.html";
  let mine = $state.raw<Plugin[]>([]);
  onMount(() => { loadPlugins().then((l) => (mine = l)); });
  async function keep(list: Plugin[]) { await savePlugins(list); mine = list; }
  async function add() {
    try {
      const [f] = await pickFiles(".html,text/html");
      if (f) { const p = readPlugin(await f.text()); await keep([...mine.filter((m) => m.name !== p.name), p]); }
    } catch (e) { editor.say(e instanceof Error ? e.message : String(e)); }
  }
</script>

<Dialog title="Plugins" {close}>
  <ul>
    {#each OURS as p}<li><span>{p.name}</span><button class="btn" aria-label="Run {p.name}" onclick={() => run(p)}>Run</button></li>{/each}
    {#each mine as p (p.name)}<li><span>{p.name}</span><button class="btn" onclick={() => keep(mine.filter((m) => m !== p))} aria-label="Remove {p.name}">Remove</button><button class="btn" aria-label="Run {p.name}" onclick={() => run(p)}>Run</button></li>{/each}
  </ul>
  <button class="btn" onclick={add}>Add a plugin file…</button>
  <p class="hint">A plugin can read and change the design you have open, so only add ones from people you trust. It can't see your other designs or your files.
    <a href={GUIDE} target="_blank" rel="noreferrer" onclick={(e) => { if (desktop) { e.preventDefault(); desktop("open_link", { url: GUIDE }); } }}>Make your own</a></p>
</Dialog>

<style>
  ul { list-style: none; margin: 0 0 0.75rem; padding: 0; }
  li { display: flex; align-items: center; gap: 0.5rem; padding: 0.375rem 0; border-bottom: 1px solid var(--line); }
  li span { flex: 1; }
</style>
