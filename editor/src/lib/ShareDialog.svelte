<script lang="ts">
  import Dialog from "./Dialog.svelte";
  import { editor } from "./editor.svelte";
  import { desktop } from "./files";
  import { LONG, MOST, pack, playPage } from "./share";

  const { close }: { close: () => void } = $props();
  let link = $state(""), copied = $state(false);
  pack(editor.file()).then((s) => (link = `${playPage()}#${s}`));
  async function copy() {
    try { await navigator.clipboard.writeText(link); copied = true; } catch { editor.say("Your browser didn't allow copying. Select the link and copy it."); }
  }
</script>

<Dialog title="Share a link" {close}>
  {#if link.length > MOST}
    <p>This design is too big for a link, most likely because of its pictures. Save the .teq file and send that, or use smaller pictures.</p>
  {:else}
    <p>Anyone with this link can see the design move, press it, and open a copy to change. They need no account.</p>
    <label class="field"><input aria-label="Link" readonly value={link} onfocus={(e) => e.currentTarget.select()} /></label>
    <div class="row gap"><button class="btn main" disabled={!link} onclick={copy}>{copied ? "Copied" : "Copy link"}</button>
      {#if desktop}<button class="btn" disabled={!link} onclick={() => desktop!("open_link", { url: link })}>Look at it</button>{:else}<a class="btn" href={link} target="_blank" rel="noreferrer">Look at it</a>{/if}</div>
    {#if link.length > LONG}<p class="hint warn">It's a long link ({Math.round(link.length / 1000).toLocaleString()} thousand letters), because the pictures are in it too. Email and some chat apps may cut it short, so try it first.</p>{/if}
    <p class="hint">The design is inside the link itself and isn't uploaded. If you change the design, share a new link.</p>
  {/if}
</Dialog>

<style>
  p { margin: 0 0 0.75rem; line-height: 1.5; }
  .gap { margin: 0.75rem 0; gap: 0.5rem; }
  a.btn { text-decoration: none; }
</style>
