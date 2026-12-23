<script lang="ts">
  import Dialog from "./Dialog.svelte";
  import { online } from "./online.svelte";
  const n = $derived(online.older), one = $derived(n === 1);
</script>

<Dialog title="Bring your projects along?" close={() => online.settleOlder(false)}>
  <p>There {one ? "is a project" : `are ${n} projects`} on this device from before you signed in. Put {one ? "it" : "them"} in your Google Drive to open {one ? "it" : "them"} anywhere and to get a link. Nobody else can see {one ? "it" : "them"} until you share.</p>
  <div class="row"><button class="btn" onclick={() => online.settleOlder(false)}>Keep on this device only</button><button class="btn main" onclick={() => online.settleOlder(true)}>Put in Google Drive</button></div>
</Dialog>

<style>p { margin: 0 0 1.125rem; line-height: 1.5; } .row { display: flex; flex-wrap: wrap; gap: 0.5rem; justify-content: flex-end; } .btn { min-height: 2.5rem; }</style>
