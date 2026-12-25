<script lang="ts">
  import { prepare } from "./google";
  import Icon from "./Icon.svelte";
  import { online } from "./online.svelte";
  import { why } from "./server";
  import WayMark from "./WayMark.svelte";

  /** A link that opens nothing, and what can be done about it. */
  const { home }: { home: () => void } = $props();
  let wrong = $state(""), here = $state(false), busy = $state(false);
  const shut = $derived(online.shut!), kind = $derived(shut.kind);
  if (online.able) prepare().then(() => (here = true), () => {});
  async function pick() { busy = true; wrong = ""; try { await online.chosen(shut.link); } catch (e) { wrong = why(e); } finally { busy = false; } }
  async function signIn() { busy = true; wrong = ""; try { await online.connect(); } catch (e) { wrong = why(e); } finally { busy = false; } }
</script>

<div class="shut"><div class="card">
  <span><Icon name={kind === "sign-in" || kind === "gone" || kind === "may-not" ? "lock" : kind === "away" || kind === "busy" ? "away" : "detach"} two /></span>
  {#if kind === "sign-in"}
    <h1>This one is private</h1><p>If it's yours, sign in with your Google account to open it. If somebody invited you, sign in with the account they invited.</p>
    <button class="btn way" data-google disabled={!here || busy} onclick={signIn}><WayMark way="google" />Continue with Google</button>
  {:else if kind === "gone" || kind === "may-not"}<h1>Private, or not there any more</h1>{#if online.me}<p>If you were invited, choose the file once in Google's window. From then on it just opens. You are signed in as {online.me.email}.</p><button class="btn main" data-google disabled={busy} onclick={pick}>I was invited: choose it</button>{:else}<p>Ask whoever sent it to invite you, or to let anyone with the link look.</p>{/if}<button class="btn" onclick={() => online.visit(shut.link)}>Try again</button>
  {:else if kind === "odd"}<h1>This isn't a Teqli design</h1><p>The file is there, but Teqli can't read what's in it.</p>
  {:else if kind === "off"}<h1>Links don't open here</h1><p>Open it in your browser, on teqli.teqpace.com.</p>
  {:else}<h1>It couldn't be opened</h1><p>Google Drive didn't answer. Check your connection, then try again.</p><button class="btn main" onclick={() => online.visit(shut.link)}>Try again</button>{/if}
  {#if wrong}<p class="wrong" role="alert">{wrong}</p>{/if}
  <button class="btn" onclick={home}>{online.me ? "Go to my projects" : "Go to Teqli"}</button>
</div></div>

<style>
  .way { display: flex; align-items: center; gap: 0.5rem; background: #f7f0f4 !important; color: #1c1524 !important; } .way :global(svg) { width: 1.125rem; height: 1.125rem; }
  .shut { position: fixed; inset: 0; z-index: 40; display: grid; place-items: center; background: var(--ground); padding: 1rem; } .card { width: min(100%, 27rem); background: var(--dialog); border-radius: 1.75rem; padding: 1.75rem; display: grid; gap: 0.875rem; justify-items: start; box-shadow: 0 0 0 1px var(--line), var(--shadow); }
  .card > span { width: 3.25rem; height: 3.25rem; border-radius: 1rem; background: var(--soft); display: grid; place-items: center; } .card > span :global(svg) { width: 1.625rem; height: 1.625rem; } h1 { font-size: 1.625rem; margin: 0; } p { margin: 0; line-height: 1.5; } .btn { min-height: 2.75rem; padding: 0 1.25rem; } .wrong { color: var(--danger); }
</style>
