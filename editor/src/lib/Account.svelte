<script lang="ts">
  import { prepare } from "./google";
  import Icon, { type IconName } from "./Icon.svelte";
  import Mascot from "./Mascot.svelte";
  import { online } from "./online.svelte";
  import { why } from "./server";
  import WayMark from "./WayMark.svelte";

  /** Signing in with Google, for people who want their designs in their own Google Drive, with a link. */
  const { close }: { close: () => void } = $props();
  let wrong = $state(""), busy = $state(false), here = $state(false);
  const GOOD: [IconName, string][] = [["device", "Open your designs on any computer or phone."], ["share", "Each one gets a short link. It's private until you share it."], ["lock", "Teqli only sees the files it makes. Your other files stay out of reach."]];
  // Google's window only opens right at a press, so its script has to be here first.
  const ready = () => prepare().then(() => { here = true; wrong = ""; }, (e) => { wrong = why(e); });
  ready();
  async function go() {
    if (!here) return ready();
    busy = true; wrong = "";
    try { await online.connect(); close(); } catch (e) { wrong = why(e); } finally { busy = false; }
  }
</script>

<svelte:window onkeydown={(e) => { if (e.key === "Escape") { e.stopPropagation(); close(); } }} />
<div class="gate" role="dialog" aria-modal="true" aria-label="Use Google Drive">
  <div class="side">
    <div class="form">
      <div class="logo"><Mascot /></div>
      <h1>Keep your designs in Google Drive</h1>
      <ul>{#each GOOD as [icon, text]}<li><Icon name={icon} two /><span>{text}</span></li>{/each}</ul>
      {#if wrong}<p class="wrong" role="alert">{wrong}</p>{/if}
      <button class="way" data-google disabled={busy || (!here && !wrong)} onclick={go}><WayMark way="google" />{here || !wrong ? "Continue with Google" : "Try again"}</button>
      <p class="small">There is no Teqli account. Your designs go from this browser to your own Google Drive, not through us. If Google shows a tick box for Drive, tick it.</p>
      <p class="small">See the <a href="../terms/" target="_blank" rel="noreferrer">terms</a> and the <a href="../privacy/" target="_blank" rel="noreferrer">privacy page</a>.</p>
      <button class="link quiet" onclick={close}>Not now, keep them on this device</button>
    </div>
  </div>
  <div class="show" aria-hidden="true"><div class="card">
    <svg viewBox="0 0 150 190"><path d="M75 92C70 60 45 42 22 44c-2 26 20 47 53 48Z" fill="#7bc16c" /><path d="M75 92c0-38 22-60 50-64 4 32-16 60-50 64Z" fill="#4f9d5d" /><path d="M75 118V76" stroke="#2f6b44" stroke-width="6" stroke-linecap="round" /><rect x="24" y="104" width="102" height="24" rx="6" fill="#f29a72" /><path d="M32 128h86l-9 50a8 8 0 0 1-8 7H49a8 8 0 0 1-8-7Z" fill="#e8835a" /><circle cx="60" cy="148" r="10" fill="#fff" /><circle cx="92" cy="148" r="10" fill="#fff" /><circle cx="62" cy="150" r="5" fill="#1d2b24" /><circle cx="94" cy="150" r="5" fill="#1d2b24" /></svg>
    <div><b>Morning, Ada</b><p>Your fern grew two leaves. It would love a drink.</p><i>Water it</i></div>
    <span class="who ada">Ada</span><span class="who tobi">Tobi</span></div>
    <h2>Draw it, bring it to life, and make it together.</h2></div>
</div>

<style>
  .gate { position: fixed; inset: 0; z-index: 60; display: grid; grid-template-columns: minmax(20rem, 2fr) 3fr; background: var(--ground); overflow: auto; }
  .side { display: grid; place-items: center; padding: 1.5rem; } .form { width: min(100%, 23rem); display: grid; gap: 0.75rem; }
  .logo :global(svg) { height: 3.875rem; width: auto; display: block; } h1 { font-size: 2.125rem; letter-spacing: -0.03em; margin: 0.5rem 0 0; } p { margin: 0; line-height: 1.5; } b { color: var(--bright); }
  .way { display: flex; align-items: center; justify-content: center; gap: 0.5rem; min-height: 2.75rem; border-radius: 0.875rem; background: #f7f0f4; color: #1c1524; font-weight: 700; text-decoration: none; box-shadow: 0 0 0 1px var(--field-line); } .way:hover { background: #fff; } .way :global(svg) { width: 1.125rem; height: 1.125rem; }
  .way { display: flex; align-items: center; justify-content: center; gap: 0.625rem; min-height: 2.875rem; border: 0; border-radius: 0.875rem; background: #f7f0f4; color: #1c1524; font-weight: 700; box-shadow: 0 0 0 1px var(--field-line); } .way:hover { background: #fff; } .way:disabled { opacity: 0.6; } .way :global(svg) { width: 1.125rem; height: 1.125rem; }
  ul { list-style: none; margin: 0.25rem 0; padding: 0; display: grid; gap: 0.75rem; } li { display: flex; gap: 0.75rem; line-height: 1.45; } li :global(svg) { flex: none; width: 1.25rem; height: 1.25rem; margin-top: 0.0625rem; color: var(--link); }
  .small { font-size: 0.8125rem; color: var(--muted); } .wrong { color: var(--danger); font-weight: 600; font-size: 0.875rem; }
  .link { border: 0; background: none; padding: 0.125rem 0; font: inherit; font-weight: 700; color: var(--link); text-align: left; } .link:hover { text-decoration: underline; } a { color: var(--link); } .quiet { color: var(--muted); }
  .show { margin: 0.75rem 0.75rem 0.75rem 0; border-radius: 1.75rem; background: radial-gradient(circle at 50% 42%, #3b2129, #140e1b 68%); display: grid; grid-template-rows: 1fr auto; place-items: center; padding: 2.5rem; overflow: hidden; } h2 { color: #f7f0f4; font-size: 1.625rem; max-width: 24rem; justify-self: start; margin: 0; }
  .card { position: relative; width: min(100%, 34rem); aspect-ratio: 1.45; background: #edf3e4; rotate: -3deg; display: grid; grid-template-columns: 2fr 3fr; align-items: center; gap: 1rem; padding: 2rem; color: #17352a; box-shadow: 0 2rem 4rem -1rem rgb(0 0 0 / 0.5); } .card svg { width: 100%; } .card b { font: 700 1.75rem/1.1 var(--head); color: inherit; } .card p { margin: 0.625rem 0 1rem; } .card i { display: inline-block; font-style: normal; font-weight: 700; background: #1f6b4a; color: #fff; border-radius: 2rem; padding: 0.75rem 1.75rem; }
  .who { position: absolute; border-radius: 0.25rem 0.75rem 0.75rem; padding: 0.25rem 0.625rem; font-size: 0.8125rem; font-weight: 700; color: #1c1524; } .ada { background: #ffb27a; right: 8%; top: 14%; } .tobi { background: #8fd6b4; right: 30%; bottom: 12%; }
  @media (max-width: 860px) { .gate { grid-template-columns: 1fr; } .show { display: none; } .side { padding: 2rem 1.25rem; place-items: start center; } .way, .link { min-height: 2.75rem; } h1 { font-size: 1.875rem; } }
</style>
