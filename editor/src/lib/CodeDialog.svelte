<script lang="ts">
  import { type MoveKind, moveCode, movements, MOVES, type Platform, playerCode, PLATFORMS } from "./code";
  import Dialog from "./Dialog.svelte";
  import { editor } from "./editor.svelte";
  import { fileName, playerUrl } from "./files";

  const { close }: { close: () => void } = $props();
  const node = editor.one, moves = node ? movements(editor.doc, node) : [];
  let part = $state(false), platform = $state<Platform>("web"), kind = $state<MoveKind>("css"), timeline = $state(moves[0]?.name ?? "");
  const text = $derived(part && node ? moveCode(editor.doc, node.id, timeline, kind) : playerCode(editor.doc, platform, fileName(editor.file()), playerUrl()));
  let copied = $state(false);
  const copy = async () => { try { await navigator.clipboard.writeText(text); copied = true; setTimeout(() => (copied = false), 2000); } catch { editor.say("The browser didn't allow copying. Select the code and copy it."); } };
</script>

<Dialog title="Code for developers" {close} wide>
  {#if moves.length}
    <div class="row"><label><input type="radio" name="part" checked={!part} onchange={() => (part = false)} /> The whole design, alive</label>
      <label><input type="radio" name="part" checked={part} onchange={() => (part = true)} /> Only how "{node!.name ?? node!.id}" moves, with nothing to install</label></div>
  {/if}
  <div class="row">
    {#if part}
      {#if moves.length > 1}<select aria-label="Which timeline" bind:value={timeline}>{#each moves as m}<option>{m.name}</option>{/each}</select>{/if}
      {#each MOVES as [id, name]}<button class="btn" class:on={kind === id} aria-pressed={kind === id} onclick={() => (kind = id)}>{name}</button>{/each}
    {:else}{#each PLATFORMS as [id, name]}<button class="btn" class:on={platform === id} aria-pressed={platform === id} onclick={() => (platform = id)}>{name}</button>{/each}{/if}
  </div>
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <pre tabindex="0"><code>{text}</code></pre>
  <div class="row"><button class="btn main" onclick={copy}>{copied ? "Copied" : "Copy"}</button>
    <span class="hint">{part ? "Distances are in the design's own units." : "Save the design with Export, .teq file, and put it next to this."}</span></div>
</Dialog>

<style>
  .row { display: flex; flex-wrap: wrap; gap: 0.375rem 0.875rem; align-items: center; margin-bottom: 0.75rem; }
  .row .btn { margin-right: -0.5rem; }
  .row .main { margin: 0; }
  pre { background: #140e1b; color: #e9dfe8; border-radius: 1rem; padding: 1.125rem; margin: 0 0 0.75rem; overflow: auto; max-height: 46vh; font-size: 0.75rem; line-height: 1.5; }
</style>
