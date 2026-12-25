<script lang="ts">
  import { editor } from "./editor.svelte";
  import { desktop } from "./files";
  import { history } from "./history.svelte";
  import Icon from "./Icon.svelte";
  import { recent } from "./recent";
  import type { Version } from "./versions";
  import { panels } from "./panels.svelte";

  let asking = $state<"" | "name" | "try" | "find">(""), words = $state(""), renaming = $state("");
  const DAY = 86_400_000, day = (t: number) => new Date(t).setHours(0, 0, 0, 0);
  const time = (t: number) => new Date(t).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  const things = (n: number) => `${n} ${n === 1 ? "change" : "changes"}`;
  function group(t: number) {
    const ago = Math.round((day(Date.now()) - day(t)) / DAY);
    return ago < 1 ? "Today" : ago === 1 ? "Yesterday" : ago < 7 ? "This week" : ago < 14 ? "Last week" : new Date(t).toLocaleDateString("en", { month: "long", ...(ago > 300 && { year: "numeric" }) });
  }
  const when = (t: number) => { const ago = Math.round((day(Date.now()) - day(t)) / DAY); return ago < 2 ? time(t) : `${new Date(t).toLocaleDateString("en", ago < 7 ? { weekday: "long" } : { day: "numeric", month: "short" })}, ${time(t)}`; };
  const about = (v: Version) => [v.by?.join(" and "), when(v.at), v.kept && !v.name ? "kept by Teqli" : v.count > 1 ? things(v.count) : ""].filter(Boolean).join(", ");
  const names = $derived([...new Set([...history.nowBy, ...history.list.flatMap((v) => v.by ?? [])])]);
  const list = $derived(history.list.toReversed().filter((v) => !history.who || v.by?.includes(history.who)).filter((v) => asking !== "find" || `${v.name ?? ""} ${v.kept ?? ""} ${v.text}`.toLowerCase().includes(words.trim().toLowerCase())));
  const groups = $derived.by(() => { const out: [string, Version[]][] = []; for (const v of list) { const g = group(v.at); if (out.at(-1)?.[0] === g) out.at(-1)![1].push(v); else out.push([g, [v]]); } return out; });
  const copies = $derived((void history.again, recent.copiesOf(editor.id)));
  const newest = $derived(history.list.at(-1));

  function ask(what: typeof asking) { asking = asking === what ? "" : what; words = ""; }
  function done() {
    const name = words.trim(), what = asking;
    if (!name) return;
    ask("");
    if (what === "name") history.keep("", { name }).then(() => editor.say(`Kept as “${name}”. It is never cleared away.`));
    else if (what === "try") history.tryOut(name).catch(() => editor.say("The copy couldn't be made. The device may be full."));
  }
  function menu(e: MouseEvent & { currentTarget: HTMLElement }, v: Version, button = false) {
    e.preventDefault(); e.stopPropagation();
    const b = e.currentTarget.getBoundingClientRect();
    editor.menuAt = { x: button ? b.right - 250 : e.clientX, y: button ? b.bottom + 6 : e.clientY, under: [], items: [
      [{ name: "Look at it", icon: "eye", run: () => history.look(v) }, { name: "Compare with now", icon: "compare", run: () => history.compare(v.id) }, { name: "Bring it back", icon: "undo", run: () => history.back(v) }],
      [{ name: v.name ? "Change its name" : "Name it", icon: "named", run: () => (renaming = v.id) }, ...(v.name && !v.by ? [{ name: "Take its name off", icon: "close" as const, run: () => history.name(v, "") }] : [])],
    ] };
  }
  function rename(v: Version, name: string) { if (renaming !== v.id) return; renaming = ""; name = name.trim(); if (name && name !== v.name) history.name(v, name); }
  const here = (el: HTMLInputElement) => { el.focus(); el.select(); };
</script>

<header data-grab>
  {#if history.trail}<button class="tiny" aria-label="Back to all versions" onclick={() => (history.trail = null)}><Icon name="back" /></button>{/if}
  <h2>{history.trail ? `How ${history.trail.name} changed` : "History"}</h2>
  {#if !history.trail}<button class="tiny" class:on={asking === "find"} aria-label="Find a version" title="Find a version" onclick={() => ask("find")}><Icon name="search" /></button>
    <button class="tiny" aria-label="More for History" onclick={(e) => { const b = e.currentTarget.getBoundingClientRect(); editor.menuAt = { x: b.right - 250, y: b.bottom + 6, under: [], items: [[{ name: desktop ? (history.folder ? "Keep in another Git folder…" : "Keep in a Git folder…") : "Save as a Git folder", icon: "aside", run: () => history.git().catch((e) => editor.say(typeof e === "string" ? e : "That couldn't be saved.")) }]] }; }}><Icon name="more" /></button>{/if}
  {#if !panels.phone}<button class="tiny" aria-label="Close History" title="Close History" onclick={() => history.close()}><Icon name="minus" /></button>{/if}
</header>

{#if !history.able}
  <p class="hint pad">This browser can't keep versions. Try a newer one, or save a .teq file now and then.</p>
{:else if history.trail}
  {#if !history.trail.rows}<p class="hint pad">Looking through the versions…</p>
  {:else}
    {#each history.trail.rows as { v, c } (v.id)}<button class="step" onclick={() => history.look(v)}><b>{c.kind === "added" ? "Added" : c.kind === "removed" ? "Taken out" : c.now || c.short}</b>{#if c.was}<span>Was: {c.was}</span>{/if}<small>{group(v.at)}, {when(v.at)}{v.name ? `, “${v.name}”` : ""}</small></button>
    {:else}<p class="hint pad">It has been the same in every version kept here.</p>{/each}
  {/if}
{:else}
  {#if history.from}
    <div class="copy"><Icon name="aside" two /><p><b>A copy to try</b>From {history.from.name}, which stays as it was.</p><button class="btn main" onclick={() => (history.bringing = { copy: editor.id })}>Bring it in…</button></div>
  {/if}
  <div class="two"><button class="btn" class:on={asking === "name"} aria-expanded={asking === "name"} onclick={() => ask("name")}><Icon name="named" />Name this</button>
    {#if !history.from}<button class="btn" class:on={asking === "try"} aria-expanded={asking === "try"} title="A copy to experiment in. This one stays safe" onclick={() => ask("try")}><Icon name="aside" />Try something</button>{/if}</div>
  {#if asking === "find"}<label class="field ask"><Icon name="search" /><input type="search" aria-label="Find a version" placeholder="A name, a layer, a change" bind:value={words} use:here /></label>
  {:else if asking}
    <form class="ask row" onsubmit={(e) => { e.preventDefault(); done(); }}>
      <label class="field"><input aria-label={asking === "name" ? "Name for this version" : "What are you trying?"} placeholder={asking === "name" ? "Sent to client" : "Bolder welcome"} maxlength="60" bind:value={words} use:here onkeydown={(e) => { if (e.key === "Escape") { e.stopPropagation(); ask(""); } }} /></label>
      <button class="btn main" disabled={!words.trim()}>{asking === "name" ? "Keep" : "Start"}</button></form>
    {#if asking === "try"}<p class="hint pad">You get a copy to change as you like. Bring in the parts that work, or forget it.</p>{/if}
  {/if}

  {#if copies.length && asking !== "find"}
    <h3>Copies to try</h3>
    {#each copies as r (r.id)}<div class="aside"><Icon name="aside" two /><b>{r.name}</b><button class="btn" onclick={() => (history.bringing = { copy: r.id })}>Bring it in…</button></div>{/each}
  {/if}

  {#if names.length > 1 && asking !== "find"}<div class="who" role="group" aria-label="Whose changes">{#each ["", ...names] as n}<button aria-pressed={history.who === n} onclick={() => (history.who = n)}>{n || "Everyone"}</button>{/each}</div>{/if}
  {#if history.since && asking !== "find" && (!history.who || history.nowBy.includes(history.who))}
    <h3>Now</h3>
    <div class="version now"><span class="pic new"><Icon name="pencil" /></span><span class="told"><b>{history.since.text}</b><small>{history.nowBy.length ? history.nowBy.join(" and ") : "Kept when you pause"}</small></span></div>
  {/if}
  {#each groups as [name, all] (name)}
    <h3>{name}</h3>
    {#each all as v (v.id)}
      <!-- svelte-ignore a11y_no_static_element_interactions -->
      <div class="version" class:on={history.past?.v.id === v.id} oncontextmenu={(e) => menu(e, v)}>
        {#if renaming === v.id}<span class="pic">{#if v.pic}<img src={v.pic} alt="" />{/if}</span><input class="renamed" aria-label="Name of this version" value={v.name ?? ""} placeholder="Sent to client" maxlength="60" use:here onblur={(e) => rename(v, e.currentTarget.value)} onkeydown={(e) => { e.stopPropagation(); if (e.key === "Enter") rename(v, e.currentTarget.value); if (e.key === "Escape") renaming = ""; }} />
        {:else}
          <button class="see" aria-pressed={history.past?.v.id === v.id} onclick={() => history.look(v)}><span class="pic">{#if v.pic}<img src={v.pic} alt="" />{/if}</span>
            <span class="told">{#if v.name}<i><Icon name="named" />{v.name}</i>{/if}<b>{v.kept && !v.name ? v.kept : v.text || "…"}</b><small>{v === newest && !history.since ? "Now" : about(v)}</small></span></button>
          <button class="tiny" aria-label="More for {history.label(v)}" onclick={(e) => menu(e, v, true)}><Icon name="more" /></button>
        {/if}
      </div>
    {/each}
  {:else}{#if asking === "find" && words}<p class="hint pad">No version says that.</p>{:else if !history.since}<p class="hint pad">Change something, then pause. Versions gather here by themselves.</p>{/if}{/each}
  <p class="foot">{names.length ? "Kept in Google Drive for about a month." : "Teqli keeps these for you on this device."} Named ones are kept for good.</p>
{/if}

<style>
  header { position: sticky; top: 0; z-index: 3; display: flex; align-items: center; gap: 0.25rem; padding: 0.875rem 0.625rem 0.5rem 1.125rem; background: var(--dialog); }
  h2 { flex: 1; font-size: 1.0625rem; margin: 0; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  h3 { font: 600 0.8125rem "Public Sans", system-ui, sans-serif; letter-spacing: 0; color: var(--muted); margin: 0.875rem 1.25rem 0.375rem; }
  .two { display: flex; gap: 0.5rem; padding: 2px 0.875rem 0.875rem; border-bottom: 1px solid var(--line); } .two .btn { flex: 1; display: flex; align-items: center; justify-content: center; gap: 0.5rem; min-height: 2.375rem; padding: 0 0.625rem; } .two :global(svg) { width: 1.0625rem; height: 1.0625rem; }
  .ask { margin: 0.75rem 0.875rem 0; } .ask .field { flex: 1; min-height: 2.375rem; } .ask > :global(svg) { width: 1.0625rem; height: 1.0625rem; } .ask.field { min-height: 2.375rem; }
  .ask input:focus { outline: none; }
  .who { display: flex; gap: 0.375rem; flex-wrap: wrap; padding: 0.75rem 0.875rem 0; } .who button { border: 0; border-radius: 62.4375rem; min-height: 2rem; padding: 0 0.8125rem; font-weight: 600; font-size: 0.8125rem; background: var(--soft); color: var(--ink); } .who [aria-pressed="true"] { background: var(--on); color: var(--on-ink); }
  .pad { padding: 0.25rem 1.25rem 0.75rem; margin-top: 0.5rem; }
  .copy { margin: 0 0.875rem 0.75rem; padding: 0.75rem 0.875rem; border-radius: 1rem; background: var(--soft); display: grid; grid-template-columns: 1.375rem 1fr; gap: 0.625rem; align-items: start; } .copy p { margin: 0; color: var(--muted); font-size: 0.8125rem; } .copy b { display: block; font-size: 0.875rem; } .copy .btn { grid-column: 1 / -1; min-height: 2.375rem; } .copy :global(svg) { width: 1.3125rem; height: 1.3125rem; color: var(--part); }
  .aside { display: flex; align-items: center; gap: 0.625rem; padding: 0.25rem 0.875rem 0.25rem 1.25rem; } .aside b { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .aside :global(svg) { width: 1.125rem; height: 1.125rem; flex: none; color: var(--part); }
  .version { display: flex; align-items: center; margin: 2px 0.5rem; border-radius: 1rem; padding-right: 0.25rem; } .version:hover { background: var(--soft); }
  .version.on { background: var(--soft); box-shadow: inset 0 0 0 2px var(--accent); }
  .version .tiny { opacity: 0; } .version:hover .tiny, .version:focus-within .tiny, .version.on .tiny { opacity: 1; }
  .see { flex: 1; min-width: 0; display: flex; align-items: center; gap: 0.75rem; border: 0; background: none; padding: 0.5rem; border-radius: 1rem; text-align: left; }
  .now { padding: 0.5rem; } .now:hover { background: none; }
  .now .told { margin-left: 0.75rem; }
  .pic { flex: none; width: 2.625rem; height: 3.375rem; border-radius: 0.5rem; overflow: hidden; background: var(--tile); display: grid; place-items: center; box-shadow: 0 0 0 1px var(--line); } .pic img { display: block; width: 100%; height: 100%; object-fit: cover; object-position: top; }
  .new { color: var(--steel); } .new :global(svg) { width: 1.25rem; height: 1.25rem; }
  .told { min-width: 0; display: grid; justify-items: start; line-height: 1.35; } .told b { font-weight: 600; max-width: 100%; display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; } .told small { color: var(--muted); font-size: 0.7812rem; }
  .told i { display: inline-flex; align-items: center; gap: 0.3125rem; max-width: 100%; font-style: normal; font-size: 0.7812rem; font-weight: 700; color: var(--part); background: color-mix(in srgb, var(--part) 16%, transparent); border-radius: 62.4375rem; padding: 1px 0.5625rem 1px 0.375rem; margin-bottom: 2px; } .told i :global(svg) { width: 0.875rem; height: 0.875rem; flex: none; }
  .renamed { flex: 1; min-width: 0; margin: 0.5rem; border: 0; border-radius: 0.625rem; background: var(--field); box-shadow: inset 0 0 0 2px var(--link); padding: 0.5625rem 0.6875rem; color: var(--bright); outline: none; } .version > .pic { margin-left: 0.5rem; }
  .step { display: grid; width: calc(100% - 1rem); margin: 2px 0.5rem; padding: 0.5625rem 0.75rem; border: 0; background: none; border-radius: 0.875rem; text-align: left; } .step b::first-letter { text-transform: uppercase; } .step:hover { background: var(--soft); } .step span, .step small { color: var(--muted); font-size: 0.8125rem; } .step b { font-weight: 600; }
  .foot { color: var(--muted); font-size: 0.7812rem; margin: 0.875rem 0 0; padding: 0.75rem 1.25rem 1.125rem; border-top: 1px solid var(--line); }
  @media (max-width: 860px) { .version .tiny { opacity: 1; width: 2.75rem; height: 2.75rem; } header .tiny { width: 2.75rem; height: 2.75rem; } .two .btn, .copy .btn, .aside .btn, .ask .btn, .ask .field { min-height: 2.75rem; } }
  @media (hover: none) { .version .tiny { opacity: 1; } }
</style>
