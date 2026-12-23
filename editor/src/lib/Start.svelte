<script lang="ts">
  import { onMount, untrack } from "svelte";
  import Cover from "./Cover.svelte";
  import Dialog from "./Dialog.svelte";
  import Face from "./Face.svelte";
  import { drive } from "./drive";
  import { online } from "./online.svelte";
  import { type Online, ROLES, why } from "./server";
  import { editor } from "./editor.svelte";
  import Icon, { type IconName } from "./Icon.svelte";
  import Mascot from "./Mascot.svelte";
  import type { Doc } from "./model";
  import { pins } from "./pins.svelte";
  import { type Recent, recent } from "./recent";
  import { aBlank, anApp, aWebsite } from "./starters";
  import { dress } from "./style";
  import { styler } from "./styler.svelte";
  import TemplateCard from "./TemplateCard.svelte";
  import { KINDS, matching, mixed } from "./template-kinds";

  /** Home: every project on this device, the templates, and the bin. `id` is the project gone back to. */
  const { use, open, account, signIn }: { use: (doc: Doc, id?: string) => void; open: () => void; account: () => void; signIn: () => void } = $props();
  editor.flush(); // so the one being worked on is here, as it is now
  let search = $state(""), kind = $state("All"), branded = $state(false), more = $state(40);
  let one = $state(false), own = $state(false), w = $state(800), h = $state(600), renaming = $state(""), sure = $state("");
  let list = $state.raw(recent.list()), bin = $state.raw(recent.bin());
  let field = $state<HTMLInputElement>();
  const view = $derived(editor.choosing || "projects");
  // Those that aren't on this device: made on another one, or shared by somebody.
  const away = $derived(online.all.filter((p) => ![...list, ...bin].some((r) => r.online?.pid === p.id)));
  const farShown = $derived(away.filter((p) => !p.deleted && p.name.toLowerCase().includes(search.trim().toLowerCase()))), farBin = $derived(away.filter((p) => p.deleted && p.role === 4));
  const offline = $derived(online.signedIn && !!online.project && !online.live && !online.paused);
  const refresh = () => online.refreshAll().then(again);
  onMount(() => { refresh(); online.sendAll(); });
  $effect(() => { if (online.again) refresh(); });
  $effect(() => { void online.waiting; void online.project?.id; untrack(again); }); // what each says about being saved
  let asking = $state.raw<{ r?: Recent; p?: Online; leave?: boolean } | null>(null);
  async function visit(p: Online) { editor.choosing = false; if (!(await online.visit(p.link)) && online.shut) { editor.choosing = "projects"; online.shut = null; editor.say("That project couldn't be opened. Check your connection."); } }
  const run = async (job: () => Promise<unknown>) => { try { await job(); } catch (e) { editor.say(why(e)); } again(); };
  /** The bin is for everyone with the link, so it is asked first. */
  async function yes() {
    const { r, p, leave } = asking!, pid = p?.id ?? r!.online!.pid;
    asking = null;
    await run(async () => {
      if (leave) return online.leave(pid);
      if (r?.id === editor.id) editor.flush();
      await online.bin(pid, "in");
      if (r) throwAway(r);
    });
  }
  const forGood = (r: Recent) => run(async () => { if (r.online?.role === 4) await online.bin(r.online.pid, "good"); recent.forget(r.id); });
  const putBack = (r: Recent) => run(async () => { if (r.online?.role === 4) await online.bin(r.online.pid, "back"); recent.back(r.id); });
  onMount(() => { if (matchMedia("(hover: hover)").matches) field?.focus(); });
  $effect(() => { void view; search = ""; sure = ""; });

  const VIEWS = [["projects", "Projects", "folder"], ["templates", "Templates", "layout"], ["bin", "Bin", "trash"]] as const;
  const SIZES: [string, string, IconName, number, number, string, number?][] = [
    ["Button", "240 × 80", "button", 240, 80, "component"], ["Phone screen", "390 × 844", "phone", 390, 844, "app"], ["Computer screen", "1440 × 900", "site", 1440, 900, "app"], ["Square post", "1080 × 1080", "post", 1080, 1080, "animated"],
    ["Poster", "A3", "poster", 1754, 2480, "print", 297], ["Business card", "85 × 55 mm", "card", 1004, 650, "print", 85],
  ];
  const STARTS: [string, string, IconName, () => void][] = [
    ["An app", "Starts with 4 linked screens", "phone", () => use(dress(anApp()))], ["A website", "Computer and phone together", "site", () => use(dress(aWebsite()))],
    ["One thing", "A button, badge or post", "button", () => (one = !one)], ["Open a file", ".teq or SVG", "open", () => open()],
  ];
  const words = $derived(search.trim().toLowerCase());
  const hit = (r: Recent) => r.screens?.find((s) => s.toLowerCase().includes(words));
  const shown = $derived(list.filter((r) => r.name.toLowerCase().includes(words) || (words && hit(r))));
  const found = $derived(pins.first(search ? matching(kind, search) : mixed(matching(kind, "")), (t) => t.id));
  const things = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;

  function when(at: number) {
    const m = Math.round((Date.now() - at) / 60_000), days = Math.floor((new Date().setHours(0, 0, 0, 0) - new Date(at).setHours(0, 0, 0, 0)) / 86_400_000);
    if (m < 1) return "just now";
    if (m < 60) return `${things(m, "minute")} ago`;
    if (days < 1) return `${things(Math.round(m / 60), "hour")} ago`;
    if (days === 1) return "yesterday";
    return days < 7 ? `on ${new Date(at).toLocaleDateString("en", { weekday: "long" })}` : new Date(at).toLocaleDateString("en", { day: "numeric", month: "long" });
  }
  const about = (r: Recent) => (r.from ? `A copy to try, from ${r.from.name}. ` : "") + (r.screens && !r.from ? `${things(r.pages ?? 1, "page")}, ${things(r.screens.length, "screen")}. ` : "") + `Changed ${when(r.at)}`;
  const again = () => { list = recent.list(); bin = recent.bin(); };
  async function go(id: string) {
    if (id === editor.id) return void (editor.choosing = false);
    const doc = await recent.open(id);
    if (doc) use(doc, id); else { recent.forget(id); again(); editor.say("That project is no longer kept on this device."); }
  }
  async function rename(r: Recent, name: string) {
    if (renaming !== r.id) return;
    renaming = "";
    name = name.trim();
    if (!name || name === r.name) return;
    if (r.id === editor.id) { editor.change((d) => { d.name = name; }); editor.flush(); } else await recent.rename(r.id, name);
    again();
  }
  function throwAway(r: Recent) {
    if (r.id === editor.id) editor.putDown();
    recent.throwAway(r.id);
    again();
    editor.say(`${r.name} is in the bin.`, { name: "Put back", run: () => putBack(r) });
  }
  function menu(e: MouseEvent & { currentTarget: HTMLElement }, r: Recent, button = false) {
    e.preventDefault(); e.stopPropagation();
    const b = e.currentTarget.getBoundingClientRect();
    editor.menuAt = { x: button ? b.right - 250 : e.clientX, y: button ? b.bottom + 6 : e.clientY, under: [], items: [
      [{ name: "Open", icon: "open", run: () => go(r.id) }, { name: "Rename", icon: "pencil", run: () => (renaming = r.id) }, { name: "Make a copy", icon: "copy", run: async () => { await recent.copy(r.id); again(); } }],
      [r.online && r.online.role < 4 ? { name: "Take off my list", icon: "close", run: () => (asking = { r, leave: true }) } : { name: "Put in the bin", icon: "trash", run: () => (r.online ? (asking = { r }) : throwAway(r)) }],
    ] };
  }
  const select = (el: HTMLInputElement) => el.select();
  const custom = () => use(aBlank("Untitled", Math.round(Math.min(8000, Math.max(1, w))), Math.round(Math.min(8000, Math.max(1, h))), "animated"));
</script>

{#snippet find(label: string, hint: string)}<label class="find"><Icon name="search" /><input type="search" bind:this={field} aria-label={label} placeholder={hint} bind:value={search} oninput={() => (more = 40)} /></label>{/snippet}

<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div class="start" role="dialog" aria-label="Start" tabindex="-1">
  <nav aria-label="Home">
    <div class="logo"><Mascot /></div>
    {#if editor.doc.nodes?.length || editor.many}<button class="back" onclick={() => (editor.choosing = false)}><Icon name="back" /><span>Back to the design</span></button>{/if}
    {#each VIEWS as [id, name, icon]}<button class="to" class:on={view === id} aria-current={view === id ? "page" : undefined} onclick={() => (editor.choosing = id)}><Icon name={icon} two={view === id} /><span>{name}</span>{#if id === "projects" && list.length + away.length - farBin.length}<small>{list.length + away.filter((p) => !p.deleted).length}</small>{:else if id === "bin" && bin.length + farBin.length}<small>{bin.length + farBin.length}</small>{/if}</button>{/each}
    {#if online.me && online.mode === "in"}<button class="me" data-google onclick={() => (online.paused ? online.connect().catch((e) => editor.say(why(e))) : account())}><Face name={online.me.name} who={online.me.id} /><span><b>{online.me.name}</b><small>{online.paused ? "Press to connect again" : offline ? "Offline. Saved here for now" : "Google Drive is on"}</small></span></button>
    {:else}<div class="kept"><b>Kept on this device</b><p>{online.able ? "Keep them in your Google Drive to open them anywhere and get links." : "Save a .teq file to move a project or keep a spare."}</p>{#if online.able}<button class="btn" onclick={signIn}>Use Google Drive</button>{/if}</div>{/if}
  </nav>

  <div class="in">
    {#if view === "projects"}
      <header><h1>{list.length || farShown.length ? "Your projects" : "What are we bringing to life?"}</h1>{#if list.length || away.length}{@render find("Find a project or screen", "Find a project or screen")}{/if}<button class="btn main new" onclick={() => use(aBlank())}><Icon name="plus" />New<span>&nbsp;project</span></button></header>
      {#if !words}
        <div class="starts">{#each STARTS as [name, about, icon, run]}<button onclick={run} aria-expanded={name === "One thing" ? one : undefined}><Icon name={icon} two /><span><b>{name}</b><small>{about}</small></span></button>{/each}</div>
        {#if one}
          <div class="starts sizes">
            {#each SIZES as [name, about, icon, width, height, type, mm]}<button onclick={() => use(aBlank(name, width, height, type, mm))}><Icon name={icon} /><span><b>{name}</b><small>{about}</small></span></button>{/each}
            {#if own}<form onsubmit={(e) => { e.preventDefault(); custom(); }}>
              <input type="number" aria-label="Width of the board" min="1" max="8000" bind:value={w} /><span>×</span><input type="number" aria-label="Height of the board" min="1" max="8000" bind:value={h} /><button class="btn go">Go</button></form>
            {:else}<button onclick={() => (own = true)}><Icon name="ruler" /><span><b>My own size</b></span></button>{/if}
          </div>
        {/if}
      {/if}
      {#if list.length || away.some((p) => !p.deleted)}
        <div class="grid big">
          {#each shown as r (r.id)}
            <!-- svelte-ignore a11y_no_static_element_interactions -->
            <div class="card" oncontextmenu={(e) => menu(e, r)}>
              <button class="frame" aria-label="Open {r.name}" onclick={() => go(r.id)}><Cover key="{r.id}{r.at}" make={() => recent.open(r.id)} /></button>
              <div class="line"><span class="told">
                {#if renaming === r.id}<!-- svelte-ignore a11y_autofocus --><input aria-label="Project name" value={r.name} autofocus use:select onblur={(e) => rename(r, e.currentTarget.value)} onkeydown={(e) => { if (e.key === "Enter") rename(r, e.currentTarget.value); if (e.key === "Escape") { e.stopPropagation(); renaming = ""; } }} />
                {:else}<b>{r.name}{#if r.from}<Icon name="aside" />{/if}{#if r.alive}<i title="Alive"></i>{/if}</b>{/if}
                <small>{words && !r.name.toLowerCase().includes(words) ? `Has the screen ${hit(r)}` : about(r)}{r.online && r.online.role < 4 ? `. By ${r.online.owner}` : r.waits ? ". Not in Google Drive yet" : online.signedIn && r.here ? ". On this device only" : ""}</small></span>
                <button class="tiny" aria-label="More for {r.name}" onclick={(e) => menu(e, r, true)}><Icon name="more" /></button></div>
            </div>
          {/each}
          {#each farShown as p (p.id)}
            <div class="card"><button class="frame" aria-label="Open {p.name}" onclick={() => visit(p)}><Cover key="{p.id}{p.updated}" make={() => drive.read(p.id)} /></button>
              <div class="line"><span class="told"><b>{p.name}</b><small>{p.role < 4 ? `By ${p.owner}. ${ROLES[p.role]}` : `Changed ${when(Date.parse(p.updated))}`}</small></span>
                <button class="tiny" aria-label={p.role < 4 ? `Take ${p.name} off my list` : `Put ${p.name} in the bin`} title={p.role < 4 ? "Take off my list" : "Put in the bin"} onclick={() => (asking = { p, leave: p.role < 4 })}><Icon name={p.role < 4 ? "close" : "trash"} /></button></div></div>
          {/each}
          {#if !words}<button class="card blank" onclick={() => use(aBlank())}><Icon name="plus" /><b>Start something new</b></button>{/if}
        </div>
        {#if words && !shown.length && !farShown.length}<p>No project or screen is called that.</p>{/if}
      {:else}
        <div class="over"><h2>Or start from one of these</h2><button class="btn" onclick={() => (editor.choosing = "templates")}>See every template</button></div>
        <div class="grid">{#each pins.first(mixed(matching("All", "")), (t) => t.id).slice(0, 10) as t (t.id)}<TemplateCard {t} {use} />{/each}</div>
      {/if}
    {:else if view === "templates"}
      <header><h1>Templates</h1>{@render find("Search templates", "A wedding invitation, a birthday poster, a badge…")}</header>
      <div class="over"><div class="chips" role="group" aria-label="Kind">{#each KINDS as k}<button class="btn" class:on={kind === k} aria-pressed={kind === k} onclick={() => (kind = k)}>{k}</button>{/each}</div>
        <label class="row"><input type="checkbox" bind:checked={branded} /> In my style</label></div>
      <div class="grid">{#each found.slice(0, more) as t (t.id)}<TemplateCard {t} {use} dressed={branded ? styler.saved[0] ?? true : null} />{:else}<p>Nothing is called that. Try a simpler word.</p>{/each}</div>
      {#if found.length > more}<button class="btn rest" onclick={() => (more += 60)}>Show more of {found.length}</button>{/if}
    {:else}
      <header><h1>Bin</h1>{#if bin.length + farBin.length}<button class="btn" class:risk={sure === "all"} onclick={async () => { if (sure !== "all") return void (sure = "all"); sure = ""; for (const r of [...bin]) await forGood(r); for (const p of [...farBin]) await run(() => online.bin(p.id, "good")); }}>{sure === "all" ? "Delete all for good? This can't be undone" : "Empty the bin"}</button>{/if}</header>
      {#if bin.length + farBin.length}
        <div class="grid big">
          {#each bin as r (r.id)}<div class="card gone">
            <span class="frame"><Cover key="{r.id}{r.at}" make={() => recent.open(r.id)} /></span>
            <div class="line"><span class="told"><b>{r.name}</b><small>Put here {when(r.gone!)}</small></span></div>
            <div class="row wrap"><button class="btn" onclick={() => putBack(r)}><Icon name="restore" />Put back</button>
              <button class="btn" class:risk={sure === r.id} onclick={() => { if (sure !== r.id) return void (sure = r.id); sure = ""; forGood(r); }}>{sure === r.id ? "Sure? No undo" : "Delete for good"}</button></div>
          </div>{/each}
          {#each farBin as p (p.id)}<div class="card gone"><span class="frame"></span><div class="line"><span class="told"><b>{p.name}</b><small>In Google Drive</small></span></div>
            <div class="row wrap"><button class="btn" onclick={() => run(() => online.bin(p.id, "back"))}><Icon name="restore" />Put back</button><button class="btn" class:risk={sure === p.id} onclick={() => { if (sure !== p.id) return void (sure = p.id); sure = ""; run(() => online.bin(p.id, "good")); }}>{sure === p.id ? "Sure? No undo" : "Delete for good"}</button></div></div>{/each}
        </div>
      {:else}<p>Nothing here. Projects you throw away wait here {online.signedIn ? "for 30 days" : "until you delete them for good"}.</p>{/if}
    {/if}
  </div>
</div>

{#if asking}{@const name = asking.r?.name ?? asking.p?.name}
  <Dialog title={asking.leave ? `Take ${name} off your list?` : `Put ${name} in the bin?`} close={() => (asking = null)}>
    <p class="ask">{asking.leave ? `It stays with ${asking.r?.online?.owner ?? asking.p?.owner}. You can only come back if the link still works or they invite you again.` : "It goes in the bin in your Google Drive too, and its link stops working for everyone. You can put it back within 30 days, and the link works again."}</p>
    <div class="row end"><button class="btn" onclick={() => (asking = null)}>Keep it</button><button class="btn risk" onclick={yes}>{asking.leave ? "Take it off" : "Put in the bin"}</button></div>
  </Dialog>{/if}

<style>
  .ask { margin: 0 0 1.125rem; line-height: 1.5; } .end { display: flex; justify-content: flex-end; gap: 0.5rem; } .end .btn { min-height: 2.5rem; }
  nav .me { margin-top: auto; background: var(--panel); min-height: 3.5rem; } .me span { display: grid; line-height: 1.3; min-width: 0; } .me b, .me small { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .start { position: fixed; inset: 0; z-index: 20; display: flex; background: var(--ground); outline: none; animation: up 0.2s ease-out; }
  @keyframes up { from { opacity: 0; } }
  nav { flex: none; width: 14.5rem; margin: 0.75rem 0 0.75rem 0.75rem; padding: 1.125rem 0.75rem 0.75rem; border-radius: 1.625rem; background: var(--menu); display: flex; flex-direction: column; gap: 0.25rem; }
  .logo { padding: 0 0.625rem 1rem; } .logo :global(svg) { width: auto; height: 3.875rem; display: block; }
  nav button { border: 0; background: none; border-radius: 0.875rem; min-height: 2.625rem; padding: 0 0.8125rem; display: flex; align-items: center; gap: 0.75rem; text-align: left; font-weight: 600; color: var(--ink); }
  nav button span { flex: 1; } nav button :global(svg) { width: 1.25rem; height: 1.25rem; color: var(--steel); flex: none; }
  nav button:hover { background: var(--panel); color: var(--bright); }
  nav .on, nav .on:hover { background: var(--soft); color: var(--bright); font-weight: 700; } nav .on :global(svg) { color: var(--bright); }
  nav small { color: var(--muted); font-weight: 600; }
  .back { margin-bottom: 0.5rem; background: var(--panel) !important; } .back:hover { background: var(--soft) !important; }
  .kept .btn { margin-top: 0.625rem; min-height: 2.25rem; width: 100%; justify-content: center; text-align: center; background: var(--soft); color: var(--bright); font-size: 0.8125rem; } .kept { margin-top: auto; background: var(--panel); border-radius: 1.125rem; padding: 0.8125rem 0.9375rem; font-size: 0.8125rem; } .kept p { margin: 0.1875rem 0 0; color: var(--muted); line-height: 1.45; }

  .in { flex: 1; min-width: 0; overflow: auto; padding: 2.125rem clamp(1.25rem, 4vw, 3.75rem) 3.75rem; }
  .in > * { max-width: 77.5rem; margin-inline: auto; }
  header { display: flex; align-items: center; gap: 0.875rem; margin-bottom: 1.5rem; min-height: 3rem; }
  h1 { font-size: clamp(1.75rem, 3.2vw, 2.625rem); letter-spacing: -0.03em; margin: 0; flex: 1; }
  .find { display: flex; align-items: center; gap: 0.625rem; width: min(19.375rem, 40vw); height: 2.875rem; padding: 0 0.9375rem; border-radius: 1rem; background: var(--field); box-shadow: inset 0 0 0 1px var(--field-line); }
  .find:focus-within { box-shadow: inset 0 0 0 2px var(--link); } .find :global(svg) { width: 1.1875rem; height: 1.1875rem; color: var(--steel); flex: none; }
  .find input { flex: 1; min-width: 0; border: 0; background: none; outline: none; color: var(--bright); }
  .new { min-height: 2.875rem; padding: 0 1.25rem 0 0.875rem; display: flex; align-items: center; gap: 0.5rem; } .new span { margin-left: -0.5rem; }
  .starts { display: grid; grid-template-columns: repeat(auto-fit, minmax(11.875rem, 1fr)); gap: 0.75rem; margin-bottom: 0.875rem; }
  .starts button, form { border: 0; display: flex; align-items: center; gap: 0.875rem; min-height: 4rem; padding: 0.5rem 1.0625rem; border-radius: 1.25rem; background: var(--panel); text-align: left; min-width: 0; transition: background 0.15s; }
  .starts button:hover, .starts [aria-expanded="true"] { background: var(--soft); } .starts button > :global(svg) { width: 1.625rem; height: 1.625rem; color: var(--steel); flex: none; }
  .starts span { display: grid; line-height: 1.3; min-width: 0; } .sizes button, form { min-height: 3.5rem; border-radius: 1.0625rem; background: transparent; box-shadow: inset 0 0 0 1px var(--line); } .sizes { grid-template-columns: repeat(auto-fit, minmax(10.25rem, 1fr)); animation: up 0.2s; }
  form { gap: 0.375rem; padding: 0 0.625rem; } form input { width: 3.375rem; border: 0; border-radius: 0.5625rem; background: var(--field); box-shadow: inset 0 0 0 1px var(--field-line); padding: 0.4375rem 0.25rem; text-align: center; } form .btn { display: block; min-height: 2.125rem; padding: 0.25rem 0.75rem; box-shadow: none; }

  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(12.5rem, 1fr)); gap: 1.25rem 1.125rem; }
  .big { grid-template-columns: repeat(auto-fill, minmax(16.875rem, 1fr)); gap: 1.625rem 1.25rem; margin-top: 1.875rem; }
  .card { min-width: 0; }
  .frame { display: block; width: 100%; aspect-ratio: 1.68; border: 0; padding: 0; border-radius: 1.375rem; overflow: hidden; background: var(--soft); transition: box-shadow 0.2s; isolation: isolate; }
  .card:hover > button.frame { box-shadow: 0 0 0 2.5px var(--accent); }
  .line { display: flex; align-items: flex-start; gap: 0.375rem; padding: 0.625rem 0 0 0.25rem; } .told { flex: 1; min-width: 0; display: grid; } .told b :global(svg) { display: inline-block; width: 1.0625rem; height: 1.0625rem; margin-left: 0.4375rem; vertical-align: -0.1875rem; color: var(--part); }
  .line b { font: 700 1.0625rem/1.25 var(--head); letter-spacing: -0.01em; display: flex; align-items: center; gap: 0.625rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .line i { width: 0.4375rem; height: 0.4375rem; margin: 0 0.25rem; border-radius: 50%; background: var(--accent); box-shadow: 0 0 0 0.1875rem var(--glow); flex: none; }
  .line input { border: 0; border-radius: 0.5rem; padding: 0.1875rem 0.5rem; margin: -0.1875rem 0 -0.1875rem -0.5rem; background: var(--field); box-shadow: inset 0 0 0 1px var(--field-line); color: var(--bright); font: 700 1.0625rem/1.25 var(--head); min-width: 0; }
  small { color: var(--muted); font-size: 0.8125rem; }
  .blank { aspect-ratio: 1.68; border: 2px solid var(--line); background: none; border-radius: 1.375rem; display: grid; place-content: center; justify-items: center; gap: 0.625rem; } .blank:hover { border-color: var(--accent); } .blank :global(svg) { width: 1.625rem; height: 1.625rem; color: var(--accent); }
  .gone .frame { opacity: 0.6; } .gone .row { margin-top: 0.625rem; } .gone .btn { display: inline-flex; align-items: center; gap: 0.4375rem; }
  .risk, .risk:hover { background: var(--danger) !important; color: #3b0712; } :global([data-look="light"]) .risk { color: #fff; }
  .over { display: flex; flex-wrap: wrap; align-items: center; gap: 0.625rem 1.125rem; margin: 2rem auto 0.875rem; justify-content: space-between; } header + .over { margin-top: 0; } h2 { font-size: 1.25rem; margin: 0; }
  .chips { display: flex; gap: 0.4375rem; flex-wrap: wrap; } .chips .btn { min-height: 2rem; padding: 0.1875rem 0.875rem; }
  .rest { margin-top: 1.375rem; display: block; }
  @media (max-width: 860px) {
    .start { flex-direction: column-reverse; }
    nav { width: auto; margin: 0 0.5rem 0.5rem; padding: 0.3125rem; border-radius: 1.375rem; flex-direction: row; } .logo, .kept { display: none; }
    nav button, .back { flex: 1; flex-direction: column; justify-content: center; gap: 0.1875rem; min-height: 3.625rem; padding: 0 0.25rem; margin: 0; font-size: 0.7188rem; background: none !important; text-align: center; } nav .on { background: var(--soft) !important; } nav button span { flex: none; } nav small { display: none; }
    .in { padding: 1rem 1rem 1.5rem; } header { flex-wrap: wrap; margin-bottom: 1rem; gap: 0.75rem; } h1 { font-size: 1.75rem; } .find { order: 3; width: 100%; } .new { min-height: 2.875rem; } .new span { display: none; }
    .starts { grid-template-columns: 1fr 1fr; gap: 0.625rem; } .starts button { padding: 0.5rem 0.75rem; gap: 0.625rem; } .starts:not(.sizes) small { display: none; } .starts button { min-height: 3.5rem; }
    .grid { grid-template-columns: 1fr 1fr; gap: 1rem 0.75rem; } .big { margin-top: 1.25rem; } .big .card:first-child:not(.gone) { grid-column: 1 / -1; } .line b { font-size: 1rem; }
    .tiny { width: 2.5rem; height: 2.5rem; margin: -0.25rem -0.375rem 0 0; } .chips .btn { min-height: 2.5rem; } .line input { min-height: 2.5rem; } .over .btn { min-height: 2.625rem; } .gone .btn { min-height: 2.625rem; } form .btn { min-height: 2.625rem; flex: none; }
  }
</style>
