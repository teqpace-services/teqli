<script lang="ts">
  import { onMount } from "svelte";
  import Cover from "./Cover.svelte";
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
  const { use, open }: { use: (doc: Doc, id?: string) => void; open: () => void } = $props();
  editor.flush(); // so the one being worked on is here, as it is now
  let search = $state(""), kind = $state("All"), branded = $state(false), more = $state(40);
  let one = $state(false), own = $state(false), w = $state(800), h = $state(600), renaming = $state(""), sure = $state("");
  let list = $state.raw(recent.list()), bin = $state.raw(recent.bin());
  let field = $state<HTMLInputElement>();
  const view = $derived(editor.choosing || "projects");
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
    editor.say(`${r.name} is in the bin.`, { name: "Put back", run: () => { recent.back(r.id); again(); } });
  }
  function menu(e: MouseEvent & { currentTarget: HTMLElement }, r: Recent, button = false) {
    e.preventDefault(); e.stopPropagation();
    const b = e.currentTarget.getBoundingClientRect();
    editor.menuAt = { x: button ? b.right - 250 : e.clientX, y: button ? b.bottom + 6 : e.clientY, under: [], items: [
      [{ name: "Open", icon: "open", run: () => go(r.id) }, { name: "Rename", icon: "pencil", run: () => (renaming = r.id) }, { name: "Make a copy", icon: "copy", run: async () => { await recent.copy(r.id); again(); } }],
      [{ name: "Put in the bin", icon: "trash", run: () => throwAway(r) }],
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
    {#each VIEWS as [id, name, icon]}<button class="to" class:on={view === id} aria-current={view === id ? "page" : undefined} onclick={() => (editor.choosing = id)}><Icon name={icon} two={view === id} /><span>{name}</span>{#if id === "projects" && list.length}<small>{list.length}</small>{:else if id === "bin" && bin.length}<small>{bin.length}</small>{/if}</button>{/each}
    <div class="kept"><b>Kept on this device</b><p>No account needed. Save a .teq file to move a project or keep a spare.</p></div>
  </nav>

  <div class="in">
    {#if view === "projects"}
      <header><h1>{list.length ? "Your projects" : "What are we bringing to life?"}</h1>{#if list.length}{@render find("Find a project or screen", "Find a project or screen")}{/if}<button class="btn main new" onclick={() => use(aBlank())}><Icon name="plus" />New<span>&nbsp;project</span></button></header>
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
      {#if list.length}
        <div class="grid big">
          {#each shown as r (r.id)}
            <!-- svelte-ignore a11y_no_static_element_interactions -->
            <div class="card" oncontextmenu={(e) => menu(e, r)}>
              <button class="frame" aria-label="Open {r.name}" onclick={() => go(r.id)}><Cover key="{r.id}{r.at}" make={() => recent.open(r.id)} /></button>
              <div class="line"><span class="told">
                {#if renaming === r.id}<!-- svelte-ignore a11y_autofocus --><input aria-label="Project name" value={r.name} autofocus use:select onblur={(e) => rename(r, e.currentTarget.value)} onkeydown={(e) => { if (e.key === "Enter") rename(r, e.currentTarget.value); if (e.key === "Escape") { e.stopPropagation(); renaming = ""; } }} />
                {:else}<b>{r.name}{#if r.from}<Icon name="aside" />{/if}{#if r.alive}<i title="Alive"></i>{/if}</b>{/if}
                <small>{words && !r.name.toLowerCase().includes(words) ? `Has the screen ${hit(r)}` : about(r)}</small></span>
                <button class="tiny" aria-label="More for {r.name}" onclick={(e) => menu(e, r, true)}><Icon name="more" /></button></div>
            </div>
          {/each}
          {#if !words}<button class="card blank" onclick={() => use(aBlank())}><Icon name="plus" /><b>Start something new</b></button>{/if}
        </div>
        {#if words && !shown.length}<p>No project or screen is called that.</p>{/if}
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
      <header><h1>Bin</h1>{#if bin.length}<button class="btn" class:risk={sure === "all"} onclick={() => { if (sure !== "all") return void (sure = "all"); for (const r of bin) recent.forget(r.id); sure = ""; again(); }}>{sure === "all" ? "Delete all for good? This can't be undone" : "Empty the bin"}</button>{/if}</header>
      {#if bin.length}
        <div class="grid big">
          {#each bin as r (r.id)}<div class="card gone">
            <span class="frame"><Cover key="{r.id}{r.at}" make={() => recent.open(r.id)} /></span>
            <div class="line"><span class="told"><b>{r.name}</b><small>Put here {when(r.gone!)}</small></span></div>
            <div class="row wrap"><button class="btn" onclick={() => { recent.back(r.id); again(); }}><Icon name="restore" />Put back</button>
              <button class="btn" class:risk={sure === r.id} onclick={() => { if (sure !== r.id) return void (sure = r.id); recent.forget(r.id); sure = ""; again(); }}>{sure === r.id ? "Sure? No undo" : "Delete for good"}</button></div>
          </div>{/each}
        </div>
      {:else}<p>Nothing here. Projects you throw away wait here until you delete them for good.</p>{/if}
    {/if}
  </div>
</div>

<style>
  .start { position: fixed; inset: 0; z-index: 20; display: flex; background: var(--ground); outline: none; animation: up 0.2s ease-out; }
  @keyframes up { from { opacity: 0; } }
  nav { flex: none; width: 232px; margin: 12px 0 12px 12px; padding: 18px 12px 12px; border-radius: 26px; background: var(--menu); display: flex; flex-direction: column; gap: 4px; }
  .logo { padding: 0 10px 16px; } .logo :global(svg) { width: auto; height: 62px; display: block; }
  nav button { border: 0; background: none; border-radius: 14px; min-height: 42px; padding: 0 13px; display: flex; align-items: center; gap: 12px; text-align: left; font-weight: 600; color: var(--ink); }
  nav button span { flex: 1; } nav button :global(svg) { width: 20px; height: 20px; color: var(--steel); flex: none; }
  nav button:hover { background: var(--panel); color: var(--bright); }
  nav .on, nav .on:hover { background: var(--soft); color: var(--bright); font-weight: 700; } nav .on :global(svg) { color: var(--bright); }
  nav small { color: var(--muted); font-weight: 600; }
  .back { margin-bottom: 8px; background: var(--panel) !important; } .back:hover { background: var(--soft) !important; }
  .kept { margin-top: auto; background: var(--panel); border-radius: 18px; padding: 13px 15px; font-size: 13px; } .kept p { margin: 3px 0 0; color: var(--muted); line-height: 1.45; }

  .in { flex: 1; min-width: 0; overflow: auto; padding: 34px clamp(20px, 4vw, 60px) 60px; }
  .in > * { max-width: 1240px; margin-inline: auto; }
  header { display: flex; align-items: center; gap: 14px; margin-bottom: 24px; min-height: 48px; }
  h1 { font-size: clamp(28px, 3.2vw, 42px); letter-spacing: -0.03em; margin: 0; flex: 1; }
  .find { display: flex; align-items: center; gap: 10px; width: min(310px, 40vw); height: 46px; padding: 0 15px; border-radius: 16px; background: var(--field); box-shadow: inset 0 0 0 1px var(--field-line); }
  .find:focus-within { box-shadow: inset 0 0 0 2px var(--link); } .find :global(svg) { width: 19px; height: 19px; color: var(--steel); flex: none; }
  .find input { flex: 1; min-width: 0; border: 0; background: none; outline: none; color: var(--bright); }
  .new { min-height: 46px; padding: 0 20px 0 14px; display: flex; align-items: center; gap: 8px; } .new span { margin-left: -8px; }
  .starts { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 12px; margin-bottom: 14px; }
  .starts button, form { border: 0; display: flex; align-items: center; gap: 14px; min-height: 64px; padding: 8px 17px; border-radius: 20px; background: var(--panel); text-align: left; min-width: 0; transition: background 0.15s; }
  .starts button:hover, .starts [aria-expanded="true"] { background: var(--soft); } .starts button > :global(svg) { width: 26px; height: 26px; color: var(--steel); flex: none; }
  .starts span { display: grid; line-height: 1.3; min-width: 0; } .sizes button, form { min-height: 56px; border-radius: 17px; background: transparent; box-shadow: inset 0 0 0 1px var(--line); } .sizes { grid-template-columns: repeat(auto-fit, minmax(164px, 1fr)); animation: up 0.2s; }
  form { gap: 6px; padding: 0 10px; } form input { width: 54px; border: 0; border-radius: 9px; background: var(--field); box-shadow: inset 0 0 0 1px var(--field-line); padding: 7px 4px; text-align: center; } form .btn { display: block; min-height: 34px; padding: 4px 12px; box-shadow: none; }

  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 20px 18px; }
  .big { grid-template-columns: repeat(auto-fill, minmax(270px, 1fr)); gap: 26px 20px; margin-top: 30px; }
  .card { min-width: 0; }
  .frame { display: block; width: 100%; aspect-ratio: 1.68; border: 0; padding: 0; border-radius: 22px; overflow: hidden; background: var(--soft); transition: box-shadow 0.2s; isolation: isolate; }
  .card:hover > button.frame { box-shadow: 0 0 0 2.5px var(--accent); }
  .line { display: flex; align-items: flex-start; gap: 6px; padding: 10px 0 0 4px; } .told { flex: 1; min-width: 0; display: grid; } .told b :global(svg) { display: inline-block; width: 17px; height: 17px; margin-left: 7px; vertical-align: -3px; color: var(--part); }
  .line b { font: 700 17px/1.25 var(--head); letter-spacing: -0.01em; display: flex; align-items: center; gap: 10px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .line i { width: 7px; height: 7px; margin: 0 4px; border-radius: 50%; background: var(--accent); box-shadow: 0 0 0 3px var(--glow); flex: none; }
  .line input { border: 0; border-radius: 8px; padding: 3px 8px; margin: -3px 0 -3px -8px; background: var(--field); box-shadow: inset 0 0 0 1px var(--field-line); color: var(--bright); font: 700 17px/1.25 var(--head); min-width: 0; }
  small { color: var(--muted); font-size: 13px; }
  .blank { aspect-ratio: 1.68; border: 2px solid var(--line); background: none; border-radius: 22px; display: grid; place-content: center; justify-items: center; gap: 10px; } .blank:hover { border-color: var(--accent); } .blank :global(svg) { width: 26px; height: 26px; color: var(--accent); }
  .gone .frame { opacity: 0.6; } .gone .row { margin-top: 10px; } .gone .btn { display: inline-flex; align-items: center; gap: 7px; }
  .risk, .risk:hover { background: var(--danger) !important; color: #3b0712; } :global([data-look="light"]) .risk { color: #fff; }
  .over { display: flex; flex-wrap: wrap; align-items: center; gap: 10px 18px; margin: 32px auto 14px; justify-content: space-between; } header + .over { margin-top: 0; } h2 { font-size: 20px; margin: 0; }
  .chips { display: flex; gap: 7px; flex-wrap: wrap; } .chips .btn { min-height: 32px; padding: 3px 14px; }
  .rest { margin-top: 22px; display: block; }
  @media (max-width: 860px) {
    .start { flex-direction: column-reverse; }
    nav { width: auto; margin: 0 8px 8px; padding: 5px; border-radius: 22px; flex-direction: row; } .logo, .kept { display: none; }
    nav button, .back { flex: 1; flex-direction: column; justify-content: center; gap: 3px; min-height: 58px; padding: 0 4px; margin: 0; font-size: 11.5px; background: none !important; text-align: center; } nav .on { background: var(--soft) !important; } nav button span { flex: none; } nav small { display: none; }
    .in { padding: 16px 16px 24px; } header { flex-wrap: wrap; margin-bottom: 16px; gap: 12px; } h1 { font-size: 28px; } .find { order: 3; width: 100%; } .new { min-height: 46px; } .new span { display: none; }
    .starts { grid-template-columns: 1fr 1fr; gap: 10px; } .starts button { padding: 8px 12px; gap: 10px; } .starts:not(.sizes) small { display: none; } .starts button { min-height: 56px; }
    .grid { grid-template-columns: 1fr 1fr; gap: 16px 12px; } .big { margin-top: 20px; } .big .card:first-child:not(.gone) { grid-column: 1 / -1; } .line b { font-size: 16px; }
    .tiny { width: 40px; height: 40px; margin: -4px -6px 0 0; } .chips .btn { min-height: 40px; } .line input { min-height: 40px; } .over .btn { min-height: 42px; } .gone .btn { min-height: 42px; } form .btn { min-height: 42px; flex: none; }
  }
</style>
