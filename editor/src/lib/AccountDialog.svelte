<script lang="ts">
  import Dialog from "./Dialog.svelte";
  import Face from "./Face.svelte";
  import { online } from "./online.svelte";
  import { why } from "./server";

  /** Who is signed in with Google, and the way out. */
  const { close }: { close: () => void } = $props();
  let wrong = $state(""), busy = $state(false);
  const run = async (job: () => Promise<unknown>) => { busy = true; wrong = ""; try { await job(); } catch (e) { wrong = why(e); } finally { busy = false; } };
</script>

<Dialog title="Google Drive" {close}>
  {#if online.me}<div class="who"><Face name={online.me.name} who={online.me.id} /><span><b>{online.me.name}</b><small>{online.me.email}</small></span></div>{/if}
  <p>{online.paused ? "Google needs you to connect again. Until then your work is kept on this device." : "Your projects are saved in a folder called Teqli in your Google Drive. Each is an ordinary file that you can move, download or delete there."}</p>
  {#if wrong}<p class="wrong" role="alert">{wrong}</p>{/if}
  <div class="row">{#if online.paused}<button class="btn main" data-google disabled={busy} onclick={() => run(() => online.connect())}>Connect again</button>{/if}<button class="btn" disabled={busy} onclick={() => run(async () => { await online.signOut(); close(); })}>Sign out</button></div>
  <p class="hint">Signing out takes these projects off this device. They stay in your Google Drive. To take Teqli's access away altogether, use <a href="https://myaccount.google.com/connections" target="_blank" rel="noreferrer">your Google account</a>.</p>
</Dialog>

<style>
  .who { display: flex; align-items: center; gap: 0.75rem; } .who span { display: grid; line-height: 1.35; min-width: 0; } small { color: var(--muted); overflow: hidden; text-overflow: ellipsis; } p { margin: 0.875rem 0 0; line-height: 1.5; } .row { display: flex; gap: 0.5rem; margin-top: 1rem; } .btn { min-height: 2.5rem; } a { color: var(--link); } .wrong { color: var(--danger); font-weight: 600; }
  @media (max-width: 860px) { .btn { min-height: 2.75rem; } }
</style>
