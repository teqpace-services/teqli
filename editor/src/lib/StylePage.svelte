<script lang="ts">
  import { ALIVE } from "./alive";
  import { colourWord } from "./colours";
  import { editor } from "./editor.svelte";
  import { pickFiles, saveAs } from "./files";
  import { OURS } from "./fonts";
  import Icon, { type IconName } from "./Icon.svelte";
  import { contrast } from "./looks";
  import { readFont, readImage } from "./media";
  import type { Entry } from "./menus";
  import { LOOK_NAMES, readableOn, type Style } from "./model";
  import { panels } from "./panels.svelte";
  import { asCode, inkOf, type Lang, PAIRS, ramp, shownName } from "./style";
  import StyleAdvanced from "./StyleAdvanced.svelte";
  import StyleSample from "./StyleSample.svelte";
  import StyleStart from "./StyleStart.svelte";
  import { styler } from "./styler.svelte";
  import { loadTeqons } from "./teqons";
  import { onMount } from "svelte";
  import { feel } from "../../../bindings/web/player.js";
  import { styleGuide } from "./style-guide";
  import { bringIn, fromTokensFile, toTokensFile } from "./tokens-file";

  const s = $derived(styler.sheet.style);
  let lib = $state.raw<Awaited<ReturnType<typeof loadTeqons>> | null>(null), open = $state("");
  onMount(() => { loadTeqons().then((l) => (lib = l), () => {}); });

  const MAIN = ["#2457F5", "#7B2FBE", "#1F7A4D", "#0E7490", "#BE2457", "#1E2A44"], SECOND = ["#FFB020", "#34C796", "#FF7A9A", "#5FB2FF"];
  const PAGES: [string, string][] = [["#FFFFFF", "#151A2D"], ["#F2F5FC", "#151A2D"], ["#FDF6EC", "#2B1A12"], ["#10131C", "#F5F7FF"]];
  const LOOKS = LOOK_NAMES;
  const ICONS: [Style["icons"], string][] = [[{ style: "line", weight: "regular", corners: "round" }, "Line"], [{ style: "duo", weight: "regular", corners: "round" }, "Two tones"], [{ style: "solid", weight: "regular", corners: "round" }, "Solid"]];
  const WAYS = [["still", "Still"], ["bouncy", "Bouncy"], ["gentle", "Gentle"]] as const;
  const val = (id: string, dark = styler.dark) => { const t = styler.by.get(id); return String((dark ? t?.dark : undefined) ?? t?.value ?? "#000000"); };
  const poor = $derived(contrast(s.text, s.background) < 4.5), apart = $derived(contrast(s.primary, s.secondary) >= 1.5);
  const text = $derived(contrast(val("ink"), val("paper"))), button = $derived(contrast(val("onMain"), val("main")));
  const ratio = (v: number) => v.toFixed(1).replace(".0", "");
  const nameOf = (c: string) => { const w = colourWord(c); return w[0].toUpperCase() + w.slice(1); };

  function pick(e: MouseEvent & { currentTarget: HTMLElement }, label: string, key: "primary" | "secondary" | "background" | "text") {
    const r = e.currentTarget.getBoundingClientRect();
    editor.picking = { label, x: Math.min(r.right + 12, innerWidth - 300), y: r.top - 40, value: () => styler.sheet.style[key], set: (v) => v && styler.choose({ [key]: v.slice(0, 7) }), solid: true };
  }
  /** Saving again makes a new edition: a few words say what changed, for the designs that use it. */
  let noting = $state(false), note = $state("");
  const savedBefore = $derived(!!s.from && styler.saved.some((x) => x.id === s.from!.id));
  const store = () => { if (savedBefore && !noting) { noting = true; note = ""; return; } noting = false; attempt(() => styler.save(note)); };
  const pictures = $derived(styler.newer ? styler.beforeAfter() : null);
  async function attempt(job: () => Promise<unknown>) { try { await job(); } catch (e) { editor.say(e instanceof Error ? e.message : String(e)); } }
  const myFont = (which: "head" | "body" | "both") => attempt(async () => {
    const files = await pickFiles(".ttf,.otf", true);
    if (!files.length) return;
    const fonts = await Promise.all(files.map(readFont)), family = fonts[0].family;
    await styler.addFonts(fonts);
    styler.choose({ fonts: { head: which === "body" ? s.fonts.head : family, body: which === "head" ? s.fonts.body : family } });
  });
  const logo = (dark = false) => attempt(async () => { const [f] = await pickFiles("image/png,image/jpeg,image/webp,image/svg+xml"); if (!f) return; const pic = await readImage(f, f.name); styler.choose(dark ? { logoDark: pic } : { logos: [pic, ...(s.logos ?? []).slice(1)] }); });

  /** A tokens file from Figma's variables, Tokens Studio or any design system, into this style. */
  const bring = () => attempt(async () => {
    const [f] = await pickFiles(".json,application/json");
    if (!f) return;
    const reading = fromTokensFile(await f.text());
    if (!reading.tokens.length) throw new Error(`Nothing in ${f.name} could be used${reading.left.length ? `: Teqli has no ${reading.left.join(", ")} yet` : ""}.`);
    const { sheet, added, changed } = bringIn(styler.sheet, reading);
    if (!added && !changed) return editor.say("Everything in it is already the same here.");
    styler.put(sheet);
    const n = (k: number, one: string) => `${k} ${one}${k === 1 ? "" : "s"}`;
    editor.say([added && `${n(added, "name")} added`, changed && `${n(changed, "name")} changed`].filter(Boolean).join(", ") + `${reading.left.length ? `. Left out: ${reading.left.join(", ")}` : ""}.`, { name: "Undo", run: styler.undo });
  });
  const sendOut = () => attempt(async () => {
    const name = (s.name || "style").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "style";
    await saveAs(`${name}.tokens.json`, new Blob([JSON.stringify(toTokensFile(styler.sheet.tokens, s.name), null, 2)], { type: "application/json" }));
  });
  const copy = (lang: Lang) => navigator.clipboard.writeText(asCode(styler.sheet.tokens, lang)).then(() => editor.say("Copied. Paste it in your code."), () => editor.say("This browser wouldn't copy it."));
  function more(e: MouseEvent & { currentTarget: HTMLElement }) {
    const r = e.currentTarget.getBoundingClientRect();
    const items: Entry[][] = [
      [{ name: "Start from another style…", icon: "style", run: () => (styler.starting = true) }, { name: "Save for other designs", icon: "save", run: store }],
      [{ name: "Add a style guide to this project", icon: "book", run: () => { if (styler.changed) styler.use(); editor.styling = false; editor.addAsScreen(styleGuide(styler.sheet), "Style guide"); editor.say("Added as a screen. Share or print it like any other."); } }],
      [{ name: "Bring in tokens…", icon: "open", run: bring }, { name: "Save as a tokens file", icon: "download", run: sendOut }],
      ([["css", "Copy as CSS"], ["dart", "Copy for Flutter"], ["kotlin", "Copy for Android"], ["swift", "Copy for iPhone"]] as [Lang, string][]).map(([l, name]) => ({ name, icon: "code", run: () => copy(l) })),
      ...(s.without?.length ? [[{ name: `Put back ${s.without.length === 1 ? "the name" : `${s.without.length} names`} taken out`, icon: "undo" as const, run: () => styler.choose({ without: undefined }) }]] : []),
      ...(styler.hand.length ? [[{ name: `Undo ${styler.hand.length === 1 ? "the change" : `all ${styler.hand.length} changes`} made by hand`, icon: "undo" as const, run: () => styler.release(styler.hand.map((t) => t.id)) }]] : []),
    ];
    editor.menuAt = { x: r.left, y: r.bottom + 6, under: [], items };
  }
  const ROWS: [string, string, () => string][] = [["colours", "Colours", () => `${nameOf(s.primary)} and ${nameOf(s.secondary).toLowerCase()}`], ["letters", "Letters", () => `${s.fonts.head || "Phone's own"}, ${s.heads} headings`], ["buttons", "Buttons", () => LOOKS.find(([id]) => id === s.look)![1]], ["shape", "Corners and space", () => `${s.corners[0].toUpperCase()}${s.corners.slice(1)}, ${s.space}`], ["icons", "Icons and logo", () => `${ICONS.find(([i]) => i.style === s.icons.style)?.[1] ?? "Teqons"}${s.logos?.length ? ", your logo" : ""}`], ["moves", "Movement", () => `${WAYS.find(([id]) => id === s.moves.way)![1]}${s.feel?.buzz || s.feel?.sound ? `, ${[s.feel.buzz && "buzzes", s.feel.sound && "sounds"].filter(Boolean).join(" and ")}` : ""}`]];
</script>

{#snippet seg(label: string, list: readonly (readonly [string, string])[], now: string, set: (v: string) => void)}
  <div class="seg big" role="group" aria-label={label}>{#each list as [v, name]}<button aria-pressed={now === v} onclick={() => set(v)}>{name}</button>{/each}</div>
{/snippet}
{#snippet dot(c: string, on: boolean, run: () => void)}<button class="dot" class:on aria-pressed={on} aria-label={nameOf(c)} title="{nameOf(c)}, {c}" style:background={c} onclick={run}></button>{/snippet}

{#snippet main()}
  <section class="w3"><h3>Main colour <small>10 shades, made for you</small></h3>
    <div class="dots">{#each MAIN as c}{@render dot(c, s.primary === c, () => styler.choose({ primary: c }))}{/each}{#if !MAIN.includes(s.primary)}{@render dot(s.primary, true, () => {})}{/if}<button class="dot more" aria-label="Choose the main colour" title="Any colour" onclick={(e) => pick(e, "Main colour", "primary")}><Icon name="pick" /></button></div>
    <div class="ramp" aria-hidden="true">{#each ramp(s.primary) as c}<i style:background={c}></i>{/each}</div></section>
{/snippet}
{#snippet second()}
  <section class="w3"><h3>Second colour</h3>
    <div class="dots">{#each SECOND as c}{@render dot(c, s.secondary === c, () => styler.choose({ secondary: c }))}{/each}{#if !SECOND.includes(s.secondary)}{@render dot(s.secondary, true, () => {})}{/if}<button class="dot more" aria-label="Choose the second colour" title="Any colour" onclick={(e) => pick(e, "Second colour", "secondary")}><Icon name="pick" /></button></div>
    <p class="hint">{apart ? "Clearly different from the main one, even in grey." : "Close to the main one for people who see less colour. Don't let colour alone tell them apart."}</p></section>
{/snippet}
{#snippet buttons()}
  <section class="w4"><h3>Buttons <small>and every other element</small></h3>
    <div class="three five">{#each LOOKS as [id, name, about]}<button class="pic" class:on={s.look === id} aria-pressed={s.look === id} onclick={() => styler.choose({ look: id })}><span class="show" style:background={val("paper", false)}><u class={id} style:--p={val("main", false)} style:--t={val("onMain", false)} style:--e={val("accent", false)} style:--i={val("ink", false)}>Reserve</u></span><b>{name}</b><small>{about}</small></button>{/each}</div></section>
{/snippet}
{#snippet logos()}
  <section class="w2"><h3>Logo</h3>
    <div class="logo">{#if s.logos?.[0]}<img src="data:{s.logos[0].type};base64,{s.logos[0].data}" alt="Your logo" />{:else}<span style:background={s.primary} style:color={readableOn(s.primary)}>{((editor.doc.name === "Untitled" ? "" : editor.doc.name)?.match(/\p{L}/u)?.[0] ?? "N").toUpperCase()}</span>{/if}<button class="btn" onclick={() => logo()}>{s.logos?.length ? "Change" : "Add yours"}</button></div>
    {#if s.logos?.length}<div class="logo"><button class="btn" onclick={() => logo(true)}>{s.logoDark ? "Change the dark one" : "One for dark screens"}</button><button class="tiny" aria-label="Remove the logo" title="Remove the logo" onclick={() => styler.choose({ logos: undefined, logoDark: undefined })}><Icon name="trash" /></button></div>{:else}<p class="hint">Until then, your first letter stands in.</p>{/if}</section>
{/snippet}
{#snippet letters()}
  <section class="w3"><h3>Letters <button class="link" onclick={() => myFont("both")}><Icon name="plus" />My own</button></h3>
    <div class="list">{#each PAIRS as [name, f]}<button class:on={s.fonts.head === f.head && s.fonts.body === f.body} aria-pressed={s.fonts.head === f.head && s.fonts.body === f.body} onclick={() => styler.choose({ fonts: f })}><b style:font-family={`"${f.head}", system-ui`}>Ag</b><span style:font-family={`"${f.body}", system-ui`}>{name}</span></button>{/each}
      {#if !PAIRS.some(([, f]) => f.head === s.fonts.head && f.body === s.fonts.body)}<button class="on" aria-pressed="true"><b style:font-family={`"${s.fonts.head}"`}>Ag</b><span style:font-family={`"${s.fonts.body}"`}>{s.fonts.head === s.fonts.body ? s.fonts.head || "The phone's own letters" : `${s.fonts.head} with ${s.fonts.body}`}</span></button>{/if}</div></section>
{/snippet}
{#snippet heads()}<section class="w3 short"><h3>Headings</h3>{@render seg("Size of headings", [["small", "Small"], ["normal", "Normal"], ["large", "Large"]], s.heads, (v) => styler.choose({ heads: v as "normal" }))}</section>{/snippet}
{#snippet paper()}
  <section class="w3"><h3>Background and text</h3>
    <div class="four">{#each PAGES as [b, t]}<button class="aa" class:on={s.background === b && s.text === t} aria-pressed={s.background === b && s.text === t} aria-label="{nameOf(t)} words on {nameOf(b).toLowerCase()}" style:background={b} style:color={t} onclick={() => styler.choose({ background: b, text: t })}>Aa</button>{/each}</div>
    <div class="own"><button class="btn" onclick={(e) => pick(e, "Background", "background")}><i style:background={s.background}></i>Background</button><button class="btn" onclick={(e) => pick(e, "Text", "text")}><i style:background={s.text}></i>Text</button></div>
    {#if poor}<p class="hint warn"><Icon name="warn" />Those words are hard to read there, so {nameOf(inkOf(s)).toLowerCase()} is used.</p>{/if}</section>
{/snippet}
{#snippet header()}
  <section class="w3"><h3>Page header</h3><div class="three">{#each [["left", "Name on the left"], ["center", "Name in the middle"], ["big", "Big title below"]] as const as [id, name]}<button class="pic bar {id}" class:on={s.header === id} aria-pressed={s.header === id} aria-label={name} title={name} onclick={() => styler.choose({ header: id })}><span class="show" style:background={val("paper", false)} style:--p={val("main", false)} style:--q={val("edge-strong", false)} style:--i={val("ink", false)}><i></i><s></s><s></s><em></em></span></button>{/each}</div></section>
{/snippet}
{#snippet icons()}
  <section class="w3"><h3>Icons <small>Teqons</small></h3><div class="three">{#each ICONS as [i, name]}<button class="pic" class:on={s.icons.style === i.style} aria-pressed={s.icons.style === i.style} aria-label={name} title={name} onclick={() => styler.choose({ icons: i })}><span class="show" style:background={val("paper", false)}>{#if lib}{@html lib.renderTeqon(lib.icons.calendar, { ...i, primary: val("link", false), secondary: val("accent", false), size: 26, id: `pick-${i.style}` })}{/if}</span></button>{/each}</div></section>
{/snippet}
{#snippet corners()}<section class="w2 short"><h3>Corners</h3>{@render seg("Corners", [["sharp", "Sharp"], ["medium", "Medium"], ["round", "Round"]], s.corners, (v) => styler.choose({ corners: v as "round" }))}</section>{/snippet}
{#snippet space()}<section class="w2 short"><h3>Space</h3>{@render seg("Space", [["tight", "Tight"], ["normal", "Normal"], ["roomy", "Roomy"]], s.space, (v) => styler.choose({ space: v as "normal" }))}</section>{/snippet}
{#snippet moves()}<section class="w2 short"><h3>Movement</h3>{@render seg("Movement", WAYS, s.moves.way, (v) => styler.choose({ moves: { way: v as "bouncy" } }))}
  {#each [["buzz", "Buzz when pressed", "On phones that can"], ["sound", "Small sounds", "Quiet clicks and chimes"]] as const as [k, name, more]}
    <label class="turn"><span>{name}<small>{more}</small></span><input type="checkbox" role="switch" checked={!!s.feel?.[k]} onchange={(e) => { const on = e.currentTarget.checked, f = { ...s.feel, [k]: on || undefined }; styler.choose({ feel: f.buzz || f.sound ? f : undefined }); if (on) feel("done", { buzz: k === "buzz", sound: k === "sound" }); }} /></label>
  {/each}</section>{/snippet}
{#snippet kept()}{#if styler.hand.length}<p class="kept"><Icon name="pencil" /><span>{styler.hand.length === 1 ? `You changed ${shownName(styler.hand[0].name)} by hand, so it stays.` : `You changed ${styler.hand.length} names by hand, so they stay.`}</span><button class="btn" onclick={() => styler.release(styler.hand.map((t) => t.id))}>Fill {styler.hand.length === 1 ? "it" : "them"} in again</button></p>{/if}{/snippet}

{#snippet sample()}
  <div class="try">
    <div class="head"><h3>Live sample</h3>{#if s.dark !== false && val("paper", true) !== val("paper", false)}<div class="seg" role="group" aria-label="Show the sample"><button aria-pressed={!styler.dark} onclick={() => (styler.dark = false)}><Icon name="sun" />Light</button><button aria-pressed={styler.dark} onclick={() => (styler.dark = true)}><Icon name="moon" />Dark</button></div>{/if}</div>
    <div class="scroll"><StyleSample style={s} tokens={styler.sheet.tokens} dark={styler.dark && s.dark !== false} /></div>
    <p class="read" class:poor={text < 4.5 || button < 4.5}><Icon name={text < 4.5 || button < 4.5 ? "warn" : "good"} />{text < 4.5 || button < 4.5 ? "Hard to read" : "Easy to read"}: text {ratio(text)} to 1, words on buttons {ratio(button)} to 1</p>
    <label class="turn"><span>Turns dark when the phone does</span><input type="checkbox" role="switch" checked={s.dark !== false} onchange={(e) => styler.choose({ dark: e.currentTarget.checked ? undefined : false })} /></label>
  </div>
{/snippet}
{#snippet tabs()}<div class="switch" role="tablist" aria-label="How much to show">{#each [[false, "Simple"], [true, "Advanced"]] as const as [on, name]}<button role="tab" aria-selected={styler.advanced === on} onclick={() => (styler.advanced = on)}>{name}</button>{/each}</div>{/snippet}

<section class="page" aria-label="Style">
  <header class="top">
    <div class="isle name"><button class="tiny" aria-label="Back to the design" title="Back to the design (Esc)" onclick={() => (editor.styling = false)}><Icon name="back" /></button>
      <div><input aria-label="Name of this style" value={s.name} onchange={(e) => styler.choose({ name: e.currentTarget.value.trim() || "My style" })} />{#if !panels.phone}<span>{styler.changed ? "Not in this design yet" : `All ${styler.sheet.tokens.length} names are filled in`}</span>{/if}</div>
      <button class="tiny" aria-label="More about this style" title="More" onclick={more}><Icon name="caret" /></button>
      {#if !panels.phone}<button class="tiny" aria-label="Undo" title="Undo" disabled={!styler.canUndo} onclick={styler.undo}><Icon name="undo" /></button><button class="tiny" aria-label="Redo" title="Redo" disabled={!styler.canRedo} onclick={styler.redo}><Icon name="redo" /></button>{/if}</div>
    {#if !panels.phone}{@render tabs()}{/if}
    <div class="isle">{#if !panels.phone}<button class="btn" onclick={store}>Save for other designs</button>{/if}<button class="btn main" onclick={() => styler.use()}><Icon name="check" />{panels.phone ? "Use it" : "Use in this design"}</button></div>
  </header>
  {#if noting}<form class="newer" onsubmit={(e) => { e.preventDefault(); store(); }}><Icon name="save" /><label class="field note"><span class="sr">What changed</span><input placeholder="What changed? Designs that use it will see this" bind:value={note} maxlength="140" {@attach (el) => el.focus()} /></label><button type="button" class="btn" onclick={() => (noting = false)}>Cancel</button><button class="btn main">Save {s.name} {(styler.saved.find((x) => x.id === s.from?.id)?.edition ?? 1) + 1}</button></form>{/if}
  {#if styler.newer}{@const n = styler.newer}{@const told = styler.told}<div class="newer ready"><Icon name="style" /><span><b>“{n.style.name}”{n.edition ? ` ${n.edition}` : ""} is ready</b>{#if told.some((t) => t.big)}<em class="big">Names were taken out</em>{/if}
      {#each told.filter((t) => t.note) as t}<small>{t.edition}: {t.note}</small>{/each}
      {#if told.some((t) => t.gone?.length)}<small>This design keeps its own copy of {told.flatMap((t) => t.gone ?? []).slice(0, 4).join(", ")}, so nothing in it breaks.</small>{/if}</span>
    {#if pictures}<span class="pair" aria-label="This design before and after"><figure><img alt="Now" src={pictures.before} /><figcaption>Now</figcaption></figure><figure><img alt="With the update" src={pictures.after} /><figcaption>Updated</figcaption></figure></span>{/if}
    <button class="btn" onclick={() => styler.stay()}>Stay on this one</button><button class="btn main" onclick={() => styler.update()}>Update this project</button></div>{/if}

  {#if panels.phone}
    <div class="phone">{@render tabs()}
      {#if styler.advanced}<StyleAdvanced />{:else}
        <div class="peek"><StyleSample style={s} tokens={styler.sheet.tokens} dark={styler.dark && s.dark !== false} brief /></div>{@render kept()}
        {#each ROWS as [id, name, now]}<button class="go" onclick={() => (open = id)}><b>{name}</b><span>{now()}</span><Icon name="next" /></button>{/each}
        <button class="go" onclick={() => (open = "sample")}><b>See it all</b><span>On a whole screen</span><Icon name="next" /></button>
        <button class="go" onclick={store}><b>Save</b><span>For other designs</span><Icon name="save" /></button>
      {/if}</div>
    {#if open}<div class="sheet" role="dialog" aria-label={ROWS.find(([id]) => id === open)?.[1] ?? "Sample"}><div class="grab"><h2>{ROWS.find(([id]) => id === open)?.[1] ?? "Sample"}</h2><button class="btn" onclick={() => { open = ""; editor.picking = null; }}>Done</button></div>
      {#if open === "colours"}{@render main()}{@render second()}{@render paper()}{:else if open === "letters"}{@render letters()}{@render heads()}{:else if open === "buttons"}{@render buttons()}{:else if open === "shape"}{@render corners()}{@render space()}{@render header()}{:else if open === "icons"}{@render icons()}{@render logos()}{:else if open === "moves"}{@render moves()}{:else}{@render sample()}{/if}</div>{/if}
  {:else if styler.advanced}<StyleAdvanced />
  {:else}
    <div class="simple"><div class="choices">{@render kept()}{@render main()}{@render second()}{@render buttons()}{@render logos()}{@render letters()}<div class="w3 stack">{@render heads()}{@render paper()}</div>{@render header()}{@render icons()}{@render corners()}{@render space()}{@render moves()}</div>{@render sample()}</div>
  {/if}
  {#if styler.starting}<StyleStart />{/if}
</section>

<style>
  .page { position: absolute; inset: 0; z-index: 9; background: var(--stage); display: flex; flex-direction: column; gap: 0.75rem; padding: 0.875rem; animation: in 0.16s ease-out; } @keyframes in { from { opacity: 0; } }
  h3 { font-size: 0.9375rem; margin: 0; display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; } h3 small { font: 400 0.7812rem "Public Sans", sans-serif; letter-spacing: 0; color: var(--muted); }
  .top { display: flex; align-items: center; justify-content: space-between; gap: 0.625rem; flex: none; } .isle { display: flex; align-items: center; gap: 0.375rem; height: 3.625rem; padding: 0 0.5625rem; border-radius: 1.25rem; background: var(--dialog); box-shadow: 0 0 0 1px var(--line); } .isle .btn { min-height: 2.5rem; padding: 0 1.0625rem; display: inline-flex; align-items: center; gap: 0.4375rem; }
  .name > div { display: grid; } .name input { font: 700 1.0625rem/1.2 var(--head); letter-spacing: -0.015em; color: var(--bright); background: none; border: 0; border-radius: 0.5rem; padding: 1px 0.4375rem; width: 11.875rem; text-overflow: ellipsis; } .name input:hover { background: var(--soft); } .name span { color: var(--muted); font-size: 0.75rem; padding-left: 0.4375rem; line-height: 1.25; }
  .switch { display: flex; background: var(--menu); box-shadow: 0 0 0 1px var(--line); border-radius: 62.4375rem; padding: 0.25rem; gap: 2px; } .switch button { border: 0; background: none; border-radius: 62.4375rem; padding: 0 1.25rem; min-height: 2.125rem; font-weight: 600; color: var(--muted); } .switch button[aria-selected="true"] { background: var(--on); color: var(--on-ink); }
  .newer { display: flex; align-items: center; gap: 0.75rem; padding: 0.625rem 0.75rem 0.625rem 1.125rem; border-radius: 1.125rem; background: var(--soft); flex: none; } .newer span { flex: 1; } .newer :global(svg) { width: 1.25rem; flex: none; } .newer span small { display: block; color: var(--muted); margin-top: 2px; } .big { font-style: normal; font-size: 0.75rem; font-weight: 600; margin-left: 0.5rem; padding: 2px 0.5rem; border-radius: 6.1875rem; background: var(--paper); } .note { flex: 1; } .note input { width: 100%; } .pair { display: flex; gap: 0.5rem; flex: none !important; } .pair figure { margin: 0; text-align: center; font-size: 0.7188rem; color: var(--muted); } .pair img { display: block; height: 4rem; max-width: 6.875rem; object-fit: contain; border-radius: 0.5rem; background: var(--paper); box-shadow: 0 0 0 1px var(--line); } .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  .simple { flex: 1; min-height: 0; display: grid; grid-template-columns: minmax(0, 1.25fr) minmax(21.25rem, 1fr); gap: 0.75rem; } .choices { overflow: auto; display: grid; grid-template-columns: repeat(6, 1fr); gap: 0.625rem; align-content: start; border-radius: 1.25rem; }
  section section, .try { background: var(--dialog); border-radius: 1.25rem; box-shadow: inset 0 0 0 1px var(--line); padding: 0.875rem 1rem 1rem; display: flex; flex-direction: column; gap: 0.75rem; min-width: 0; } section.short { gap: 0.625rem; } .w3 { grid-column: span 3; } .w4 { grid-column: span 4; } .w2 { grid-column: span 2; } .stack { display: grid; gap: 0.625rem; align-content: start; } .hint { margin: 0 !important; line-height: 1.4; } .warn { color: var(--warn); display: flex; gap: 0.5rem; } .warn :global(svg) { width: 1.0625rem; flex: none; }
  .dots { display: flex; flex-wrap: wrap; gap: 0.5625rem 0.5rem; } .dot { width: 2rem; height: 2rem; border-radius: 50%; border: 0; padding: 0; box-shadow: inset 0 0 0 1px rgb(128 128 128 / 0.35); transition: transform 0.15s; } .dot:hover { transform: scale(1.08); } .dot.on, .aa.on, .pic.on, .list .on { outline: 2px solid var(--accent); outline-offset: 2px; } .dot.more { background: var(--soft); color: var(--bright); box-shadow: none; display: grid; place-items: center; } .dot.more :global(svg) { width: 1.0625rem; }
  .ramp { display: flex; height: 0.8125rem; border-radius: 0.4375rem; overflow: hidden; } .ramp i { flex: 1; }
  .three { display: grid; grid-template-columns: repeat(3, 1fr); gap: 0.625rem; } .five { grid-template-columns: repeat(auto-fill, minmax(9.375rem, 1fr)); } .four { display: grid; grid-template-columns: repeat(4, 1fr); gap: 0.5rem; } .pic { border: 0; padding: 0; border-radius: 0.875rem; background: var(--field); overflow: clip; text-align: left; display: grid; } .pic b { padding: 0.5rem 0.75rem 0; } .pic > small { padding: 0 0.75rem 0.625rem; color: var(--muted); } .pic.on { outline-offset: 0; }
  .show { height: 4.25rem; display: grid; place-items: center; } .show u { text-decoration: none; background: var(--p); color: var(--t); font: 600 0.875rem "Public Sans", sans-serif; padding: 0.5625rem 1.0625rem; border-radius: 0.625rem; } .show .soft { border-radius: 0.75rem; box-shadow: 0 0.5rem 1.125rem -0.3125rem var(--p); } .show .playful { border-radius: 0.8125rem; box-shadow: 0 0 0 2px var(--i), 0.25rem 0.3125rem 0 1px var(--e); rotate: -3deg; } .show .outline { background: transparent; color: var(--i); box-shadow: inset 0 0 0 1.5px var(--i); } .show .bold { border-radius: 0.5rem; box-shadow: 0 0 0 2.5px var(--i), 0.25rem 0.25rem 0 2.5px var(--i); } .show .round { border-radius: 6.1875rem; box-shadow: 0 0.5rem 1.125rem -0.3125rem var(--p); } .show .raised { border-radius: 0.75rem; box-shadow: 0 0.875rem 1.625rem -0.375rem var(--p); translate: 0 -0.1875rem; } .show .glass { background: color-mix(in srgb, var(--p) 72%, transparent); border-radius: 0.875rem; box-shadow: inset 0 0 0 1px #FFFFFF66, 0 0.625rem 1.5rem -0.5rem var(--p); } .show .paper { border-radius: 0.25rem; box-shadow: 0 2px 0 color-mix(in srgb, var(--p) 60%, #000); } .show .glow { border-radius: 0.75rem; box-shadow: 0 0 1.375rem 2px color-mix(in srgb, var(--p) 70%, transparent); } .show :global(svg) { width: 1.75rem; height: 1.75rem; }
  .bar .show { height: 3.25rem; position: relative; } .bar i { position: absolute; left: 0.75rem; top: 0.6875rem; width: 0.75rem; height: 0.75rem; border-radius: 0.25rem; background: var(--p); } .bar s { position: absolute; right: 0.75rem; top: 0.9375rem; width: 1rem; height: 0.25rem; border-radius: 2px; background: var(--q); } .bar s + s { right: 2.0625rem; } .bar em { display: none; } .center i { left: calc(50% - 0.375rem); } .center s + s { right: auto; left: 0.75rem; } .bar.big em { display: block; position: absolute; left: 0.75rem; bottom: 0.625rem; width: 46%; height: 0.5rem; border-radius: 0.25rem; background: var(--i); } .bar.big s + s { display: none; }
  .logo { display: flex; align-items: center; gap: 0.625rem; min-width: 0; } .logo span { flex: none; width: 2.75rem; height: 2.75rem; border-radius: 0.8125rem; display: grid; place-items: center; font: 700 1.3125rem var(--head); } .logo img { height: 2.75rem; max-width: 5.625rem; object-fit: contain; background: #fff; border-radius: 0.625rem; padding: 0.25rem; } .logo .btn { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
  .link { border: 0; background: none; color: var(--link); font: 600 0.8125rem "Public Sans", sans-serif; display: inline-flex; align-items: center; gap: 0.3125rem; padding: 2px 0.25rem; letter-spacing: 0; } .link :global(svg) { width: 0.9375rem; }
  .list { display: grid; gap: 0.4375rem; } .list button { display: flex; align-items: center; gap: 0.75rem; border: 0; background: var(--field); border-radius: 0.75rem; padding: 0.5rem 0.8125rem; text-align: left; } .list b { font-size: 1.25rem; width: 1.875rem; } .list .on { outline-offset: 0; }
  .aa { height: 2.75rem; border: 0; border-radius: 0.75rem; font: 700 1.0625rem var(--head); box-shadow: inset 0 0 0 1px rgb(128 128 128 / 0.3); } .own { display: flex; gap: 0.5rem; } .own .btn { flex: 1; display: inline-flex; align-items: center; justify-content: center; gap: 0.5rem; padding: 0 0.5rem; } .own i { width: 1rem; height: 1rem; border-radius: 50%; box-shadow: inset 0 0 0 1px rgb(128 128 128 / 0.5); }
  .seg.big { padding: 0.25rem; } .seg.big button { height: 2.125rem; padding: 0 0.25rem; } .seg.big button[aria-pressed="true"] { box-shadow: 0 0 0 2px var(--accent); }
  .kept { grid-column: 1 / -1; display: flex; align-items: center; gap: 0.625rem; margin: 0; background: var(--warn-soft); color: var(--warn); border-radius: 1rem; padding: 0.5625rem 0.625rem 0.5625rem 0.9375rem; } .kept span { flex: 1; } .kept :global(svg) { width: 1.125rem; flex: none; }
  .try { min-height: 0; gap: 0.625rem; } .head { display: flex; justify-content: space-between; align-items: center; min-height: 2.125rem; } .head .seg button { padding: 0 0.6875rem; } .scroll { flex: 1; min-height: 0; overflow: auto; border-radius: 1.25rem; } .read { display: flex; align-items: center; gap: 0.5rem; margin: 0; color: var(--good); font-size: 0.8125rem; } .read.poor { color: var(--danger); } .read :global(svg) { width: 1.125rem; flex: none; } .turn { font-size: 0.8438rem; min-height: 1.5rem; } .turn small { display: block; color: var(--muted); font-size: 0.75rem; }
  .phone { flex: 1; min-height: 0; overflow: auto; display: flex; flex-direction: column; gap: 0.5rem; } .phone > :global(*) { flex: none; } .phone .switch { align-self: stretch; } .phone .switch button { flex: 1; min-height: 2.75rem; } .peek { border-radius: 1.25rem; overflow: hidden; } .go { display: flex; align-items: center; gap: 0.625rem; min-height: 3.5rem; border: 0; border-radius: 1.0625rem; background: var(--dialog); padding: 0 0.875rem; text-align: left; } .go span { margin-left: auto; color: var(--muted); } .go :global(svg) { width: 1.125rem; color: var(--steel); }
  .sheet { position: absolute; inset: auto 0 0; max-height: 72%; overflow: auto; background: var(--dialog); border-radius: 1.625rem 1.625rem 0 0; padding: 0 0.5rem 0.875rem; box-shadow: var(--shadow), 0 0 0 1px var(--line); animation: up 0.2s ease-out; } @keyframes up { from { transform: translateY(1.875rem); opacity: 0; } } .sheet section, .sheet .try { box-shadow: none; padding: 0.5rem 0.625rem 0.75rem; } .grab { position: sticky; top: 0; z-index: 2; background: var(--dialog); display: flex; justify-content: space-between; align-items: center; padding: 0.875rem 0.625rem 0.5rem; } .grab h2 { margin: 0; font-size: 1.1875rem; } .grab .btn, .sheet .btn { min-height: 2.75rem; } .sheet .scroll { overflow: visible; }
  @media (max-width: 860px) { .page { padding: 0.5rem; gap: 0.5rem; z-index: 12; border-radius: 1.375rem; } .isle { height: 3.25rem; padding: 0 0.3125rem; min-width: 0; } .name { flex: 1; } .name > div { flex: 1; min-width: 0; } .name input { width: 100%; min-height: 2.75rem; } .tiny { width: 2.75rem; height: 2.75rem; } .dot { width: 2.75rem; height: 2.75rem; } .seg.big button { height: 2.75rem; } .newer { flex-wrap: wrap; } }
  @media (min-width: 861px) and (max-width: 1180px) { .choices { grid-template-columns: repeat(3, 1fr); } .w4 { grid-column: span 3; } .w2 { grid-column: span 3; } }
</style>
