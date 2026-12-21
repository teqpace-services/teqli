<script lang="ts">
  import { onMount } from "svelte";
  import { themed } from "../../../bindings/web/player.js";
  import { editor } from "./editor.svelte";
  import { CASES, enlarged, inCase, troublesOf } from "./element-checks";
  import { KINS, type Kind, type Props } from "./element-kit";
  import ElementPic from "./ElementPic.svelte";
  import { inLight, sample } from "./element-samples";
  import { KINDS, kindOf } from "./elements";
  import { FLOWS, madeFrom } from "./flow";
  import Icon, { type IconName } from "./Icon.svelte";
  import { clone, FORMAT_VERSION, LOOK_NAMES, type LookId } from "./model";
  import MovesPage from "./MovesPage.svelte";
  import { panels } from "./panels.svelte";
  import { join } from "./project";
  import PropFields from "./PropFields.svelte";
  import { sheetOf, usual } from "./style";
  import { styler } from "./styler.svelte";
  import { loadTeqons } from "./teqons";
  import type { Doc } from "./model";

  /** The library, opened up: every state of an element, real words, waiting, moving, and whole screens. */
  let ready = $state(false);
  onMount(() => { loadTeqons().then(() => (ready = true), () => (ready = true)); });
  const page = $derived(editor.library!.page), kind = $derived(kindOf(page));
  const LOOKS = LOOK_NAMES;
  type Look = LookId;
  let dark = $state(false);
  const mine = $derived(sheetOf(editor.file(), usual.now?.style)), sheet = $derived(inLight(mine, dark)), both = $derived(mine.tokens.some((t) => t.dark !== undefined)), project = $derived(sheet.style.look);
  const colour = (id: string) => String(sheet.tokens.find((t) => t.id === id)?.value ?? "#888"), paper = $derived(colour("paper")), quiet = $derived(colour("quiet")), ink = $derived(colour("ink"));
  const go = (to: string) => { editor.library = { page: to }; told = {}; again = {}; };
  const close = () => (editor.library = null);
  const MORE: [string, string, IconName][] = [["loaders", "Waiting", "loader"], ["moves", "Coming and going", "motion"], ["words", "Real words", "text"], ...FLOWS.map((f): [string, string, IconName] => [f.id, f.name, f.icon])];

  // ---- one element ----------------------------------------------------------------
  let told = $state<Record<string, Props>>({});
  const props = $derived(kind ? { ...kind.start, ...told[kind.id] } : {});
  const also = $derived.by((): [string, Props, string][] => (page === "field" ? [
    ["Password", { kind: "password", label: "Password", hint: "8 letters or more", help: "" }, "sunflower7"], ["Amount", { kind: "amount", label: "Amount", hint: "0", help: "" }, "₦25,000"], ["Phone", { kind: "phone", label: "Phone", hint: "0803 555 0142", help: "" }, "0801 234 5678"], ["When", { kind: "date", label: "When", hint: "Pick a day", help: "" }, "24 October 2026"],
  ] : page === "button" ? [["Second", { kind: "second", text: "See the menu" }, ""], ["Plain", { kind: "plain", text: "Not now" }, ""], ["Careful", { kind: "danger", text: "Delete it" }, ""], ["With an icon", { text: "Add a plant", icon: "plus" }, ""]]
    : page === "icon-button" ? [["Main", { kind: "main", icon: "plus", keeps: false }, ""], ["Plain", { kind: "plain", icon: "more-horizontal", keeps: false }, ""]] : []));
  const found = $derived.by(() => {
    if (!kind || !ready) return [];
    return [false, true].slice(0, both ? 2 : 1).flatMap((d) => LOOKS.flatMap(([look]) => kind.states.flatMap((state) => troublesOf(themed(sample(kind, mine, { look, state, props }), d ? "dark" : "light") as Doc).map((t) => ({ ...t, state: state.name }))))).filter((t) => !(t.what === "read" && /off|not now/i.test(t.state)));
  });
  const high = $derived.by(() => {
    if (!kind || !ready) return 0;
    const sizes = sample(kind, sheet, { props }).nodes!.filter((n) => n.part && (n.field || /button|checkbox|switch|tab/.test(n.access?.role ?? ""))).map((n) => Math.min(n.look.width, n.look.height));
    return sizes.length ? Math.round(Math.min(...sizes)) : 0;
  });
  const CHECKS = $derived<[string, string, boolean][]>([
    ["read", both ? "Easy to read, light and dark" : "Easy to read", !found.some((f) => f.what === "read")], ...(high ? [["tap", `${high} high: easy to tap`, !found.some((f) => f.what === "tap")] as [string, string, boolean], ["hear", "Works from the keyboard, and is read aloud", !found.some((f) => f.what === "hear")] as [string, string, boolean]] : []), ["fit", "The words fit", !found.some((f) => f.what === "fit")],
  ]);
  async function add(k: Kind, own: Props = {}, look?: Look) {
    close(); panels.phone && (editor.sheet = false);
    const id = await editor.insertElement(k, { props: clone(own) });
    if (look && look !== project) editor.elementLook(id, look);
  }

  // ---- real words -----------------------------------------------------------------
  let on = $state("long");
  const now = $derived(CASES.find((c) => c.id === on)!);
  const TESTED = ["card", "row", "field", "button", "switch", "dialog"];
  const ok = $derived.by(() => new Map(CASES.map((c) => [c.id, !ready || page !== "words" || KINDS.every((k) => !troublesOf(sample(k, { style: sheet.style, tokens: enlarged(sheet.tokens, c.big) }, { look: project, props: inCase(k, c), state: k.states[0] })).length)])));

  // ---- waiting --------------------------------------------------------------------
  let loader = $state("excited"), stage = $state(1), playing = $state(0);
  const STAGES = ["Waits", "Takes long", "Nearly there", "Done", "Failed"], waits = $derived(kindOf(loader)!);
  let worn = $state("face");
  const story = $derived({ stage });
  function whole() { clearTimeout(playing); stage = 0; const next = (i: number) => { stage = i; playing = i < 4 ? window.setTimeout(() => next(i + 1), [0, 3400, 3000, 2200][i]) : 0; }; playing = window.setTimeout(() => next(1), 250); }

  // ---- whole screens --------------------------------------------------------------
  let again = $state<object>({}), flowLook = $state<Look | "">("");
  const flowNow = $derived(FLOWS.find((f) => f.id === page));
  const flow = $derived(ready && flowNow ? flowNow.build(flowLook && flowLook !== project ? styler.seen({ look: flowLook }) : mine) : []);
  const wide = $derived((flow[0]?.board.width ?? 0) > 600);
  const whole3 = $derived(flow.length ? join({ shared: { format: "teq", formatVersion: FORMAT_VERSION, name: flowNow!.name, style: mine.style, tokens: mine.tokens, ...(editor.doc.fonts && { fonts: editor.doc.fonts }) } as never, pages: [{ id: "p1", name: "App", screens: flow.map((p) => p.board.id) }], parts: Object.fromEntries(flow.map((p) => [p.board.id, p])), home: flow[0].board.id }) : null);
  function player(el: HTMLElement, doc: Doc) { const p = document.createElement("teqli-player") as HTMLElement & { load(d: object): Promise<void> }; p.setAttribute("theme", dark ? "dark" : "light"); el.append(p); void p.load(clone(doc)); return { destroy: () => p.remove() }; }
  function addFlow() { const parts = clone(flow), names = flowNow!.names; close(); if (flowLook && flowLook !== project) styler.whole({ look: flowLook }); else if (!editor.doc.style) editor.change((d) => editor.needStyle(d)); editor.addFlow(parts, names); editor.say(`${["A screen", "Two screens", "Three screens", "Four screens"][names.length - 1] ?? `${names.length} screens`} added. Press Play to try ${names.length === 1 ? "it" : "them"}.`); }
  const title = $derived(kind?.name ?? MORE.find(([id]) => id === page)?.[1] ?? "Library");
</script>

<svelte:window onkeydowncapture={(e) => { if (e.key === "Escape" && !(e.target as HTMLElement).closest("input, textarea, select") && !editor.picking) { e.stopPropagation(); close(); } }} />

{#snippet mode()}{#if both}<div class="seg mode" role="group" aria-label="Light or dark">{#each [["Light", false], ["Dark", true]] as const as [name, is]}<button aria-pressed={dark === is} onclick={() => (dark = is)}>{name}</button>{/each}</div>{/if}{/snippet}
{#snippet list()}
  {#each KINS as kin}{@const list = KINDS.filter((k) => k.group === "Elements" && (k.kin ?? "Content") === kin)}
    {#if list.length}<h4 class="kin">{kin}</h4>{#each list as k (k.id)}<button class:on={page === k.id} aria-current={page === k.id || undefined} onclick={() => go(k.id)}><Icon name={k.icon} />{k.name}</button>{/each}{/if}
  {/each}
  <hr />{#each MORE as [id, name, icon]}<button class:on={page === id} aria-current={page === id || undefined} onclick={() => go(id)}><Icon name={icon} />{name}</button>{/each}
{/snippet}
{#snippet lookPick(value: string, set: (l: Look) => void)}<label class="field"><select aria-label="Look" {value} onchange={(e) => set(e.currentTarget.value as Look)}>{#each LOOKS as [id, name]}<option value={id}>{name}</option>{/each}</select></label>{/snippet}

<section class="page" aria-label="Library" class:small={panels.phone}>
  {#if panels.phone}
    <header class="bar"><button class="tiny" aria-label="Back to the design" onclick={close}><Icon name="back" /></button><label class="field"><select aria-label="Page of the library" value={page} onchange={(e) => go(e.currentTarget.value)}>{#each KINS as kin}{@const list = KINDS.filter((k) => k.group === "Elements" && (k.kin ?? "Content") === kin)}{#if list.length}<optgroup label={kin}>{#each list as k}<option value={k.id}>{k.name}</option>{/each}</optgroup>{/if}{/each}{#each MORE as [id, name]}<option value={id}>{name}</option>{/each}</select></label>
      {#if kind}<button class="btn main" onclick={() => add(kind, told[kind.id])}><Icon name="plus" />Add</button>{/if}</header>{@render mode()}
  {:else}<nav class="left" aria-label="Library"><div class="head"><button class="tiny" aria-label="Back to the design" title="Back to the design (Esc)" onclick={close}><Icon name="back" /></button><h2>Library</h2></div>{@render list()}{@render mode()}</nav>{/if}

  {#if !ready}<p class="hint load">Getting the library…</p>
  {:else if kind}
    <div class="middle">
      <div class="title"><div><h1>{title}</h1><p>{kind.about}</p></div>{#if !panels.phone}<button class="btn main big" onclick={() => add(kind, told[kind.id])}><Icon name="plus" />Add to my screen</button>{/if}</div>
      {#each LOOKS as [look, name] (look)}
        <div class="sheet" style:background={paper} style:color={quiet}>
          <div class="top"><h3 style:color={ink}>{name}{#if look === project}<small>This project's</small>{/if}</h3><button class="own" onclick={() => add(kind, told[kind.id], look)}>Add this one</button></div>
          <div class="states">{#each kind.states as state (state.name)}<figure><figcaption>{state.name}</figcaption><ElementPic {kind} sheet={mine} {dark} natural o={{ look, state, props, alone: true, pad: kind.over || kind.id === "card" || kind.id === "row" ? 16 : 6, fits: true, width: Math.min(kind.width, kind.states.length > 3 ? 200 : 300) }} /></figure>{/each}</div>
        </div>
      {/each}
      {#if also.length}<h3 class="also">It also comes as</h3>
        <div class="sheet" style:background={paper} style:color={quiet}><div class="states">{#each also as [name, own, typed] (name)}<button class="pickone" title="Add it" onclick={() => add(kind, own)}><span>{name}</span><ElementPic {kind} sheet={mine} {dark} natural o={{ look: project, props: own, pad: 6, fits: true, width: page === "icon-button" ? 48 : 210, ...(typed && { state: { name, typed } }) }} /></button>{/each}</div></div>{/if}
    </div>
    <aside class="right">
      <section><PropFields props={kind.props.filter((p) => p.type !== "screen")} now={props} set={(p) => (told = { ...told, [kind.id]: { ...told[kind.id], ...p } })} /></section>
      <section><h3>Try it</h3><div class="try" style:background={paper}>{#key JSON.stringify(props)}<ElementPic {kind} sheet={mine} {dark} live natural o={{ look: project, props, pad: 20, width: Math.min(kind.width, 250), ...(kind.over === "middle" ? { tall: 300 } : {}), ...(kind.id === "dialog" || kind.id === "toast" ? { state: kind.states[0] } : {}) }} />{/key}</div><p class="hint">This is the real thing. Press it, type in it, use the keyboard.</p></section>
      {#if kind.sets?.length}<section><h3>What your app can tell it</h3>{#each kind.sets as [id, says]}<p class="set"><code>{id}</code>{says}</p>{/each}</section>{/if}
      <section><h3>Checks</h3><ul class="checks">{#each CHECKS as [id, name, good] (id)}<li class:bad={!good}><Icon name={good ? "good" : "warn"} /><span>{good ? name : found.find((f) => f.what === id)?.says}</span></li>{/each}</ul></section>
    </aside>
  {:else if page === "words"}
    <div class="middle">
      <div class="title"><div><h1>Real words, real trouble</h1><p>{now.about}</p></div></div>
      <div class="three" style:background={paper} style:color={ink}>{#each LOOKS as [look, name] (look)}<div><h3>{name}</h3>{#each TESTED as id (id)}{@const k = kindOf(id)!}<ElementPic kind={k} {dark} sheet={{ style: mine.style, tokens: enlarged(mine.tokens, now.big) }} natural o={{ look, pad: 8, alone: true, width: 270, props: { ...inCase(k, now), ...(id === "button" ? { hug: false } : {}) }, state: k.states[0] }} />{/each}</div>{/each}</div>
    </div>
    <aside class="right"><section><h3>Try real words</h3><p class="hint">Every element in the library is checked with all seven, in your style.</p>
      {#each CASES as c (c.id)}<button class="case" class:on={on === c.id} aria-pressed={on === c.id} onclick={() => (on = c.id)}><Icon name={c.icon} /><span>{c.name}</span><i class:bad={!ok.get(c.id)}><Icon name={ok.get(c.id) ? "good" : "warn"} /></i></button>{/each}</section></aside>
  {:else if page === "loaders"}
    <div class="middle">
      <div class="title"><div><h1>Waiting</h1><p>Quiet ones for small waits. Ones with a feeling for waits people care about.</p></div></div>
      {#each ["Simple", "With a feeling"] as group}
        <div class="line"><h3 class="also">{group}</h3>{#if group !== "Simple"}<div class="worn"><span>Worn by</span><div class="seg">{#each [["face", "Face"], ["blob", "Blob"], ["dots", "Dots"]] as [id, name]}<button aria-pressed={worn === id} onclick={() => (worn = id)}>{name}</button>{/each}</div></div>{/if}</div>
        <div class="cards">{#each KINDS.filter((k) => k.group === group) as k (k.id)}<button class="one" class:on={loader === k.id} aria-pressed={loader === k.id} onclick={() => { loader = k.id; stage = 1; }}><span style:background={paper}>{#key worn}<ElementPic kind={k} sheet={mine} {dark} live natural o={{ look: project, pad: 14, alone: true, width: Math.min(k.width, 150), fits: true, props: { say1: "", say2: "", say3: "", say4: "", say5: "", again: "", ...(group !== "Simple" && { worn }) } }} />{/key}</span><b>{k.name}</b><small>{k.about}</small></button>{/each}</div>
      {/each}
      <p class="hint calm"><Icon name="soft" />Each is calm for people who asked for less movement, and screen readers hear Loading, Done or Failed.</p>
    </div>
    <aside class="right tall"><section class="story"><h3>A wait is a story</h3><p class="hint">One loader, five parts. Your app only says where it is. Waits under half a second show nothing at all.</p>
      <div class="scene" style:background={paper}>{#key loader + worn}<ElementPic kind={waits} sheet={mine} {dark} live natural tell={story} o={{ look: project, pad: 20, width: 240, tall: 300, props: { ...(waits.group === "With a feeling" ? { worn } : { say1: "Getting your table", say2: "Still working on it", say3: "Almost ready", say4: "It's yours", say5: "That didn't work", again: "Try again" }) } }} />{/key}</div>
      <div class="stages" role="group" aria-label="Part of the story">{#each STAGES as s, i}<button aria-pressed={stage === i + 1} onclick={() => { clearTimeout(playing); stage = i + 1; }}>{s}</button>{/each}</div>
      <button class="btn main" onclick={whole}>Play the whole story</button><button class="btn" onclick={() => add(waits, waits.group === "With a feeling" ? { worn } : {})}><Icon name="plus" />Add {waits.name.toLowerCase()}</button></section></aside>
  {:else if page === "moves"}<MovesPage {sheet} {mine} {dark} add={(k) => add(k)} />
  {:else if flowNow && whole3}
    <div class="middle phone"><div class="device" class:wide>{#key [again, flowLook, project, dark, page]}<div class="screen" use:player={whole3}></div>{/key}</div></div>
    <aside class="right"><section><h3>{flowNow.name}</h3><p class="hint">{flowNow.about} Add it whole, in your style, then change anything.</p>{@render lookPick(flowLook || project, (l) => (flowLook = l))}</section>
      <section><h3>Try it</h3><ol>{#each flowNow.tries as t}<li>{t}</li>{/each}</ol><button class="btn" onclick={() => (again = {})}>Start again</button></section>
      <section><h3>Made from</h3>{#each madeFrom(flow) as [id, n] (id)}{@const k = kindOf(id)!}<p class="from"><Icon name={k.icon} /><span>{k.name}</span><b>{n}</b></p>{/each}<button class="btn main" onclick={addFlow}><Icon name="plus" />{flow.length === 1 ? "Add this screen" : `Add these ${flow.length} screens`}</button></section></aside>
  {/if}
</section>

<style>
  .page { position: absolute; inset: 0; z-index: 9; background: var(--stage); display: grid; grid-template-columns: 14.5rem minmax(0, 1fr) 18.75rem; gap: 0.875rem; padding: 0.875rem; animation: in 0.16s ease-out; overflow: hidden; } @keyframes in { from { opacity: 0; } }
  h1 { font-size: 1.6875rem; margin: 0; letter-spacing: -0.02em; } h3 { font-size: 0.9375rem; margin: 0; } .kin { margin: 0.75rem 0.625rem 0.25rem; font-size: 0.7188rem; font-weight: 600; color: var(--muted); } .kin:first-child { margin-top: 2px; } .load { grid-column: 2 / -1; } hr { border: 0; height: 1px; background: var(--line); margin: 0.5rem 0.25rem; }
  .left, .right { align-self: start; max-height: 100%; overflow: auto; background: var(--dialog); box-shadow: inset 0 0 0 1px var(--line); border-radius: 1.375rem; padding: 0.625rem; } .head { display: flex; align-items: center; gap: 0.25rem; padding: 2px 0 0.5rem; } .head h2 { font-size: 1.125rem; margin: 0; }
  .left > button, .case { display: flex; align-items: center; gap: 0.6875rem; width: 100%; min-height: 2.25rem; border: 0; background: none; border-radius: 0.6875rem; padding: 0 0.6875rem; text-align: left; color: var(--text); } .left > button :global(svg), .case > :global(svg) { width: 1.125rem; height: 1.125rem; color: var(--steel); flex: none; } .left > button:hover, .case:hover { background: var(--field); } .left .on, .case.on { background: var(--soft); color: var(--bright); font-weight: 600; } .left .on :global(svg) { color: var(--accent); }
  .right { padding: 0; display: flex; flex-direction: column; } .right > section { padding: 0.9375rem 1rem 1.0625rem; display: grid; gap: 0.625rem; } .right > section + section { border-top: 1px solid var(--line); } .right .btn { display: inline-flex; align-items: center; justify-content: center; gap: 0.5rem; min-height: 2.5rem; }
  .middle { overflow: auto; min-width: 0; display: flex; flex-direction: column; gap: 0.75rem; padding: 0.1875rem 0.1875rem 1.25rem; margin: -0.1875rem; scrollbar-width: none; } .middle > * { flex: none; } .title { display: flex; align-items: center; justify-content: space-between; gap: 0.875rem; } .title p { margin: 2px 0 0; color: var(--muted); } .big { min-height: 2.875rem; padding: 0 1.25rem 0 0.9375rem; display: inline-flex; align-items: center; gap: 0.5rem; flex: none; }
  .sheet { border-radius: 1.25rem; padding: 0.8125rem 1.125rem 1rem; } .top { display: flex; align-items: center; justify-content: space-between; min-height: 1.875rem; } .top small { font: 400 0.7812rem "Public Sans", sans-serif; letter-spacing: 0; margin-left: 0.5625rem; opacity: 0.75; } .own { border: 0; background: rgb(128 120 140 / 0.16); border-radius: 62.4375rem; min-height: 1.875rem; padding: 0 0.8125rem; font-weight: 600; font-size: 0.8125rem; color: inherit; opacity: 0; } .sheet:hover .own, .own:focus-visible { opacity: 1; }
  .states { display: flex; flex-wrap: wrap; gap: 0.625rem 0.875rem; align-items: flex-start; } figure { margin: 0; min-width: 0; max-width: 100%; display: grid; gap: 0.25rem; } figcaption, .pickone > span { font-size: 0.7812rem; padding-left: 0.375rem; } .pickone { border: 0; background: none; padding: 0.25rem; border-radius: 0.875rem; display: grid; gap: 2px; text-align: left; color: inherit; max-width: 100%; } .pickone:hover { box-shadow: 0 0 0 2px var(--accent); } .also { margin-top: 0.25rem; }
  .try { border-radius: 0.875rem; overflow: hidden; display: grid; grid-template-columns: minmax(0, 1fr); place-items: center; min-height: 5.625rem; } .right .hint { margin: 0; } .set { margin: 0; font-size: 0.8438rem; display: flex; gap: 0.625rem; align-items: baseline; } code { font: 0.7812rem ui-monospace, monospace; background: var(--field); border-radius: 0.375rem; padding: 2px 0.375rem; }
  .checks { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.5625rem; color: var(--good); font-size: 0.875rem; } .checks li { display: flex; gap: 0.5625rem; } .checks .bad, .case i.bad { color: var(--warn); } .checks :global(svg) { width: 1.125rem; height: 1.125rem; flex: none; margin-top: 1px; }
  .three { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0.375rem 0.875rem; border-radius: 1.25rem; padding: 1rem 0.875rem; } .three > div { display: flex; flex-direction: column; gap: 0.25rem; align-items: center; min-width: 0; } .three h3 { color: inherit; align-self: flex-start; padding-left: 0.5rem; } .case { min-height: 2.625rem; } .case span { flex: 1; } .case i { color: var(--good); display: grid; } .case i :global(svg) { width: 1.125rem; height: 1.125rem; }
  .line { display: flex; align-items: center; justify-content: space-between; } .worn { display: flex; align-items: center; gap: 0.625rem; color: var(--muted); font-size: 0.8125rem; } .worn .seg button { padding: 0 0.75rem; } .cards { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0.75rem; } .one { border: 0; border-radius: 1.25rem; background: var(--soft); padding: 0.875rem 1rem 0.9375rem; display: grid; text-align: left; gap: 1px; } .one > span { height: 10rem; margin-bottom: 0.5625rem; border-radius: 0.8125rem; display: grid; grid-template-columns: minmax(0, 1fr); place-items: center; pointer-events: none; overflow: hidden; } .one small { color: var(--muted); font-size: 0.8125rem; } .one.on { box-shadow: 0 0 0 2px var(--accent); } .calm { display: flex; gap: 0.5625rem; align-items: center; } .calm :global(svg) { width: 1.125rem; }
  .scene { border-radius: 1.125rem; display: grid; grid-template-columns: minmax(0, 1fr); place-items: center; min-height: 18.75rem; overflow: hidden; } .stages { display: flex; flex-wrap: wrap; gap: 0.25rem; } .stages button { flex: 1 0 auto; border: 0; background: var(--field); border-radius: 0.625rem; min-height: 2.125rem; padding: 0 0.5625rem; font-size: 0.8125rem; font-weight: 600; color: var(--muted); } .stages [aria-pressed="true"] { background: var(--softer); color: var(--bright); }
  .phone { align-items: center; justify-content: center; } .device { height: min(100%, 48.75rem); aspect-ratio: 390 / 844; max-width: 100%; border-radius: 2.875rem; padding: 0.5625rem; background: #0a0710; box-shadow: 0 0 0 1px var(--field-line), var(--shadow); } .screen { height: 100%; border-radius: 2.3125rem; overflow: hidden; } .device.wide { height: auto; width: min(100%, 68.75rem); aspect-ratio: 1440 / 900; border-radius: 1.125rem; padding: 0.375rem; } .wide .screen { border-radius: 0.8125rem; } .screen :global(teqli-player) { display: block; width: 100%; height: 100%; } ol { margin: 0; padding-left: 1.25rem; font-size: 0.875rem; display: grid; gap: 0.3125rem; } .from { display: flex; align-items: center; gap: 0.625rem; margin: 0; } .from span { flex: 1; } .from b { color: var(--muted); font-weight: 400; } .from :global(svg) { width: 1.125rem; color: var(--steel); }
  @media (min-width: 861px) and (max-width: 1180px) { .page { grid-template-columns: 11.875rem minmax(0, 1fr) 16.375rem; gap: 0.625rem; } }
  .small { display: flex; flex-direction: column; padding: 0.5rem; gap: 0.625rem; overflow: auto; border-radius: 1.375rem; z-index: 12; } .small > * { flex: none; max-height: none; align-self: stretch; overflow: visible; } .bar { display: flex; gap: 0.375rem; align-items: center; position: sticky; top: 0; z-index: 3; background: var(--stage); padding: 2px 0 0.375rem; } .bar .field { flex: 1; min-height: 2.875rem; } .bar .btn { min-height: 2.875rem; display: inline-flex; align-items: center; gap: 0.375rem; } .bar .tiny { width: 2.75rem; height: 2.75rem; } .small .three, .small .cards { grid-template-columns: 1fr; } .small .own { opacity: 1; min-height: 2.5rem; } .small .device { height: 38.75rem; } .small .one > span { height: 8.125rem; }
  .mode { margin: 0.75rem 2px 2px; } .small .mode { margin: 0; }
</style>
