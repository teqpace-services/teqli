<script lang="ts">
  import { chat } from "./chat.svelte";
  import Dialog from "./Dialog.svelte";
  import { editor } from "./editor.svelte";
  import { desktop, exportTeq } from "./files";
  import Icon from "./Icon.svelte";
  import Invited from "./Invited.svelte";
  import { online } from "./online.svelte";
  import { why } from "./server";
  import { LONG, MOST, pack, playPage } from "./share";

  const { close, signIn }: { close: () => void; signIn: () => void } = $props();
  let link = $state(""), copied = $state(false), wrong = $state(""), busy = $state(false);
  const p = $derived(online.project), short = $derived((p?.url ?? "").replace(/^https?:\/\//, ""));
  if (!online.signedIn && !chat.link) pack(editor.file()).then((s) => (link = `${playPage()}#${s}`));
  const run = async (job: () => Promise<unknown>) => { if (busy) return; busy = true; wrong = ""; try { await job(); } catch (e) { wrong = why(e); } finally { busy = false; } };
  // A project that has no link yet gets it now, when there is a connection.
  if (online.signedIn && !online.project && !online.paused) run(() => online.share());
  const connect = () => run(async () => { await online.connect(); if (!online.project) await online.share(); });
  async function copy(text: string) {
    try { await navigator.clipboard.writeText(text); copied = true; setTimeout(() => (copied = false), 2500); } catch { editor.say("Your browser didn't allow copying. Select the link and copy it."); }
  }
</script>

{#if chat.link}
  <Dialog title="Share {editor.doc.name || 'this design'}" {close}>
    <div class="box"><div class="row"><input class="url" aria-label="Link" readonly value={chat.link.replace(/^https?:\/\//, "")} onfocus={(e) => e.currentTarget.select()} /><button class="btn main" onclick={() => copy(chat.link)}><Icon name={copied ? "check" : "copy"} />{copied ? "Copied" : "Copy link"}</button></div></div>
    <p class="hint">It opens only for you, unless you have shared it. To let others look, open it on teqli.teqpace.com and choose Share there.</p>
    <div class="row gap"><a class="btn" href={chat.link} target="_blank" rel="noreferrer">Open in the browser</a></div>
  </Dialog>
{:else if !online.signedIn}
  <Dialog title="Share a link" {close}>
    {#if online.able}
      <p>Keep it in your Google Drive to get a short link that always shows your latest change.</p>
      <div class="row gap"><button class="btn main" onclick={signIn}>Get a short link</button></div>
    {/if}
    <div class:long={online.able}>
    {#if link.length > MOST}
      <p>This design is too big for a link{online.able ? " without Google Drive" : ""}, most likely because of its pictures. Save the .teq file and send that, or use smaller pictures.</p>
    {:else}
      <p>{online.able ? "Or use a long link, without signing in. " : ""}Anyone with this link can see the design move, press it, and open a copy to change. They need no account.</p>
      <label class="field"><input aria-label="Link" readonly value={link} onfocus={(e) => e.currentTarget.select()} /></label>
      <div class="row gap"><button class="btn" class:main={!online.able} disabled={!link} onclick={() => copy(link)}>{copied ? "Copied" : online.able ? "Copy long link" : "Copy link"}</button>
        {#if desktop}<button class="btn" disabled={!link} onclick={() => desktop!("open_link", { url: link })}>Look at it</button>{:else}<a class="btn" href={link} target="_blank" rel="noreferrer">Look at it</a>{/if}</div>
      {#if link.length > LONG}<p class="hint warn">It's a long link ({Math.round(link.length / 1000).toLocaleString()} thousand letters), because the pictures are in it too. Email and some chat apps may cut it short, so try it first.</p>{/if}
      <p class="hint">The design is inside the link itself and isn't uploaded. If you change the design, share a new link.</p>
    {/if}</div>
  </Dialog>
{:else if !p || !online.live}
  <Dialog title="Share {editor.doc.name || 'this design'}" {close}>
    <div class="box none"><Icon name={busy ? "share" : "away"} two /><p>{#if busy}<b>Making your link</b>It takes a few seconds.{:else if online.paused}<b>Google Drive needs you</b>Google asks again after an hour or so. Your work is safe on this device.{:else if p}<b>You're offline</b>The link is <span class="told">{short}</span>. Who can open it can be changed when you're back online.{:else}<b>No link yet</b>It's saved on this device. The link is made by itself as soon as Google Drive can be reached.{/if}</p></div>
    {#if wrong && !busy}<p class="wrong" role="alert">{wrong}</p>{/if}
    <div class="row gap">{#if online.paused}<button class="btn main" data-google disabled={busy} onclick={connect}>Connect again</button>{:else if p}<button class="btn main" onclick={() => copy(p.url)}>{copied ? "Copied" : "Copy link"}</button>{/if}<button class="btn" onclick={() => exportTeq(editor.file())}><Icon name="download" />Save a file to send instead</button></div>
  </Dialog>
{:else}
  <Dialog title="Share {editor.doc.name || 'this design'}" {close}>
    {#if p.role === 4}
      <fieldset disabled={busy}><legend>Who can open it</legend>
        {#each [[false, "lock", "Only people you invite", "The link opens nothing for anyone else."], [true, "eye", "Anyone with the link can look", "No sign-in needed. They can pass the link on. They can't change it."]] as const as [yes, icon, name, about]}
          <label class="who"><input type="radio" name="who" checked={!!p.linkRole === yes} onchange={() => run(() => online.allow(yes))} /><Icon name={icon} two /><span><b>{name}</b><small>{about}</small></span></label>{/each}
      </fieldset>
    {/if}
    <div class="box"><div class="row"><input class="url" aria-label="Link" readonly value={short} onfocus={(e) => e.currentTarget.select()} /><button class="btn main" onclick={() => copy(p.url)}><Icon name={copied ? "check" : "copy"} />{copied ? "Copied" : "Copy link"}</button></div></div>
    {#if p.role === 4}<Invited />
    {:else if online.byLink}<div class="box none late"><Icon name="lock" two /><p><b>Were you invited to change or comment?</b>Choose the file once in Google's window, and it opens for you from then on.<br /><button class="btn" data-google disabled={busy} onclick={() => run(async () => { if (await online.chosen(p.link)) close(); })}>Choose it</button></p></div>{/if}
    {#if wrong}<p class="wrong" role="alert">{wrong}</p>{/if}
    <p class="hint">The link always shows your latest saved change. The design stays in your Google Drive.</p>
  </Dialog>
{/if}

<style>
  p { margin: 0 0 0.75rem; line-height: 1.5; } .gap { margin: 0.75rem 0; gap: 0.5rem; } a.btn { text-decoration: none; }
  .btn { display: inline-flex; align-items: center; justify-content: center; gap: 0.4375rem; min-height: 2.375rem; }
  .told { color: var(--bright); }
  .box { background: var(--field); box-shadow: inset 0 0 0 1px var(--field-line); border-radius: 1.125rem; padding: 0.75rem 0.875rem; display: grid; gap: 0.625rem; } .box .row { display: flex; align-items: center; gap: 0.625rem; } .box b { flex: 1; } .box :global(svg) { width: 1.1875rem; height: 1.1875rem; flex: none; }
  .none { grid-template-columns: 1.5rem 1fr; } .none p { margin: 0; color: var(--muted); } .none b { display: block; color: var(--bright); } .none .told { display: inline; color: var(--bright); }
  .url { flex: 1; min-width: 0; border: 0; background: none; color: var(--bright); padding: 0; text-overflow: ellipsis; } .url:focus { outline: none; }
  .wrong { color: var(--danger); font-weight: 600; margin: 0.75rem 0 0; }
  fieldset { border: 0; margin: 0 0 0.875rem; padding: 0; display: grid; gap: 0.5rem; } legend { font-weight: 700; color: var(--bright); padding: 0; margin-bottom: 0.5rem; } .who { display: flex; align-items: center; gap: 0.75rem; min-height: 3.5rem; padding: 0.625rem 0.875rem; border-radius: 1.125rem; box-shadow: inset 0 0 0 1px var(--field-line); cursor: pointer; } .who:has(:checked) { box-shadow: inset 0 0 0 2px var(--accent); background: var(--field); } .who:has(:focus-visible) { outline: 2px solid var(--link); outline-offset: 2px; } .who input { position: absolute; opacity: 0; } .who :global(svg) { width: 1.375rem; height: 1.375rem; flex: none; } .who span { display: grid; line-height: 1.35; } .who b { color: var(--bright); } .who small { color: var(--muted); font-size: 0.8125rem; }
  .late { margin-top: 0.875rem; } .late .btn { margin-top: 0.625rem; }
  .box + .hint { margin-top: 0.75rem; }
  .long { margin-top: 1rem; border-top: 1px solid var(--line); padding-top: 0.875rem; }
  @media (max-width: 860px) { .btn, .field { min-height: 2.75rem; } }
</style>
