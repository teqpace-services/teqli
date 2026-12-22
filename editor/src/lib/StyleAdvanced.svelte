<script lang="ts">
  import { ALIVE, LEAVES } from "./alive";
  import { editor } from "./editor.svelte";
  import { pickFiles } from "./files";
  import { OURS } from "./fonts";
  import Icon, { type IconName } from "./Icon.svelte";
  import { contrast } from "./looks";
  import { readFont, readImage } from "./media";
  import { clone, type Letters, PRESETS, type Shadow, sliders, type Sliders, type Token, type TokenValue } from "./model";
  import Moves from "./Moves.svelte";
  import NumberField from "./NumberField.svelte";
  import { panels } from "./panels.svelte";
  import { circles, groupOf, isStandard, shade, shownName, STEPS, tell, whoFollows, without } from "./style";
  import { type Part, styler } from "./styler.svelte";
  import { readHex } from "./colours";
  import { STYLES } from "./teqons";
  import { addLogo, giveMoves } from "./put-on";
  import { history } from "./history.svelte";

  const s = $derived(styler.sheet.style), tokens = $derived(styler.sheet.tokens), by = $derived(styler.by);
  const JOBS = ["Background", "Text", "Border", "Action", "Status"];
  const partOf = (t: Token): Part => { const g = groupOf(t.name); return !isStandard(s, t.id) ? "others" : g === "Palette" ? "palette" : JOBS.includes(g) ? "jobs" : (g.toLowerCase() as Part); };
  const PARTS: [Part, string, IconName][] = [["palette", "Palette", "follow"], ["jobs", "Jobs", "drop"], ["words", "Words", "text"], ["space", "Space", "space"], ["corners", "Corners", "corners"], ["lines", "Lines", "line"], ["shadows", "Shadows", "shadow"], ["movement", "Movement", "motion"], ["icons", "Icons", "teqon"], ["logo", "Logo", "logo"], ["elements", "Elements", "element"], ["others", "Yours", "star"]];
  const here = $derived(tokens.filter((t) => partOf(t) === styler.part));
  const counts = $derived(tokens.reduce((m, t) => m.set(partOf(t), (m.get(partOf(t)) ?? 0) + 1), new Map<Part, number>([["icons", 3], ["logo", (s.logos?.length ? 1 : 0) + (s.logoDark ? 1 : 0)]])));
  const now = $derived(here.find((t) => t.id === styler.at) ?? (styler.part === "palette" ? by.get("primary-500") : here[0]));
  const followers = $derived(now ? whoFollows(editor.file(), tokens, now.id) : { layers: 0, tokens: [] });
  const last = (n: string) => n.slice(n.lastIndexOf("/") + 1), path = (n: string) => shownName(n.slice(0, Math.max(0, n.lastIndexOf("/"))));
  let search = $state(""), naming = $state(false), renaming = $state(false), removing = $state(false), detail = $state(false), instead = $state("");
  const found = $derived(search.trim() ? tokens.filter((t) => search.toLowerCase().split(/[\s/]+/).every((w) => t.name.toLowerCase().includes(w))).slice(0, 60) : []);
  function look(t: Token) { styler.part = partOf(t); styler.at = t.id; renaming = removing = false; detail = true; }
  const RAMPS = ["Primary", "Secondary", "Accent", "Neutral", "Success", "Warning", "Error", "Info"];
  const on = (hex: string) => (contrast(hex, "#FFFFFF") >= 4.5 ? "#FFFFFF" : "#11101A");
  const step = (t: Token) => last(t.name);

  function place(e: MouseEvent & { currentTarget: HTMLElement }) { const r = e.currentTarget.getBoundingClientRect(); return { x: Math.min(r.left, innerWidth - 360), y: r.bottom + 6 }; }
  /** Choose what a name points at, in light or in dark. */
  function point(e: MouseEvent & { currentTarget: HTMLElement }, t: Token, dark: boolean) {
    const prop = { color: "fill", words: "words", shadow: "shadow", number: "number" }[t.type];
    editor.follower = { ...place(e), label: shownName(t.name), prop, tokens: tokens.filter((x) => x.type === t.type), not: t.id, now: dark ? t.ofDark : t.of, back: e.currentTarget, pick: (id) => styler.token(t.id, dark ? { ofDark: id || undefined, dark: id ? undefined : t.dark } : { of: id || undefined, ...(!id && t.dark !== undefined && !t.ofDark && { dark: t.dark }) }) };
  }
  function colour(e: MouseEvent & { currentTarget: HTMLElement }, t: Token, dark: boolean) {
    const r = e.currentTarget.getBoundingClientRect(), set = (v: string) => {
      // A palette colour's 500 is the choice the other nine are made from.
      const key = t.id === "primary-500" ? "primary" : t.id === "accent" ? "secondary" : t.id === "accent-500" ? "accent" : "";
      if (key && !t.own && !dark) styler.choose({ [key]: v.slice(0, 7) }); else styler.token(t.id, dark ? { dark: v, ofDark: undefined } : { value: v, of: undefined, ...(t.ofDark === undefined && t.dark !== undefined && { dark: t.dark }) });
    };
    editor.picking = { label: shownName(t.name), x: Math.max(8, r.left - 300), y: r.top - 40, value: () => { const n = styler.by.get(t.id); return String((dark ? n?.dark : undefined) ?? n?.value); }, set: (v) => v && set(v), solid: t.id in { "primary-500": 1, accent: 1 } };
  }
  const letters = (patch: Partial<Letters>) => styler.token(now!.id, { value: { ...(now!.value as Letters), ...patch }, of: undefined }, `${now!.id} words ${Object.keys(patch)}`);
  const shadow = (patch: Partial<Shadow>, dark = false) => styler.token(now!.id, dark ? { dark: { ...(now!.dark as Shadow), ...patch } } : { value: { ...(now!.value as Shadow), ...patch }, of: undefined }, `${now!.id} shadow ${dark}`);
  const families = $derived([...new Set([...Object.keys(OURS), ...styler.fonts.map((f) => f.family), ...styler.saved.flatMap((x) => x.fonts?.map((f) => f.family) ?? []), ...(editor.doc.fonts ?? []).map((f) => f.family), ...[s.fonts.head, s.fonts.body].filter(Boolean)])]);
  async function addFont() { try { const files = await pickFiles(".ttf,.otf", true); if (!files.length) return; const fonts = await Promise.all(files.map(readFont)); await styler.addFonts(fonts); letters({ font: fonts[0].family }); } catch (e) { editor.say(String((e as Error).message ?? e)); } }
  async function logo(dark: boolean) { try { const [f] = await pickFiles("image/png,image/jpeg,image/webp,image/svg+xml"); if (!f) return; const pic = await readImage(f, f.name); styler.choose(dark ? { logoDark: pic } : { logos: [pic] }); } catch (e) { editor.say(String((e as Error).message ?? e)); } }

  let newName = $state(""), newType = $state<Token["type"]>("color");
  function make() {
    const name = newName.split("/").map((x) => x.trim()).filter(Boolean).join("/");
    if (!name) return;
    if (tokens.some((t) => t.name.toLowerCase() === name.toLowerCase())) return editor.say("There is one with that name already.");
    const value: TokenValue = newType === "color" ? s.primary : newType === "number" ? 16 : newType === "words" ? { ...(by.get("words-body")!.value as Letters) } : { ...(by.get("shadow-middle")!.value as Shadow) };
    styler.add({ name, type: newType, value }); styler.part = "others"; naming = false; newName = ""; detail = true;
  }
  function rename(to: string) {
    const name = to.split("/").map((x) => x.trim()).filter(Boolean).join("/");
    renaming = false;
    if (!name || name === now!.name) return;
    if (tokens.some((t) => t.name.toLowerCase() === name.toLowerCase())) return editor.say("There is one with that name already.");
    styler.token(now!.id, { name, ...(isStandard(s, now!.id) && { renamed: true }) });
  }
  const swaps = $derived(now ? tokens.filter((t) => t.type === now.type && t.id !== now.id && groupOf(t.name) !== "Elements" && !circles(tokens, now.id, t.id)) : []);
  /** Layers that followed a name taken out follow the other one when the style is used. */
  function remove() { const t = now!; styler.put(without(styler.sheet, t.id, instead)); if (instead && followers.layers) styler.moved = { ...styler.moved, [t.id]: instead }; removing = false; detail = false; styler.at = ""; }
  const moves = (patch: object) => styler.choose({ moves: { ...s.moves, ...patch } });
  const SLIDERS: [keyof Sliders, string][] = [["energy", "Energy"], ["curiosity", "Curiosity"], ["shyness", "Shyness"], ["playfulness", "Playfulness"], ["calm", "Calm"]];
</script>

{#snippet chip(t: Token | undefined, value: string | undefined, run: (e: MouseEvent & { currentTarget: HTMLElement }) => void, label: string)}
  <button class="chip" class:real={!t} aria-label={label} onclick={run}><i style:background={value}></i>{t ? shownName(t.name.replace(/^Palette\//, "")) : value}</button>
{/snippet}
{#snippet table(list: Token[], title = "")}
  <div class="table">{#if title}<h4>{title}</h4>{/if}
    {#each list as t (t.id)}<div class="line" class:on={now?.id === t.id}><button class="n" onclick={() => look(t)}>{last(t.name) === "Fill" || last(t.name) === "Text" ? `${t.name.split("/").at(-2)}, ${last(t.name) === "Fill" ? "fill" : "words"}` : last(t.name)}{#if t.own}<em title="Changed by hand"></em>{/if}</button>
      {#if t.type === "color"}{@render chip(by.get(t.of ?? ""), String(t.value), (e) => point(e, t, false), `${shownName(t.name)} in light`)}{@render chip(by.get(t.ofDark ?? "") ?? (t.dark === undefined ? by.get(t.of ?? "") : undefined), String(t.dark ?? t.value), (e) => point(e, t, true), `${shownName(t.name)} in dark`)}
      {:else}<button class="chip" onclick={(e) => point(e, t, false)}>{t.of ? shownName(by.get(t.of)?.name ?? "") : tell(t)}</button><span class="much">{t.of ? tell(t) : ""}</span>{/if}</div>{/each}</div>
{/snippet}

<div class="adv" class:detail class:full={!now || ["icons", "logo", "movement"].includes(styler.part)}>
  <nav class="card" aria-label="Parts of the style">
    <label class="field"><Icon name="search" /><input type="search" placeholder="Find a name" aria-label="Find a name" bind:value={search} /></label>
    {#if search.trim()}<div class="found">{#each found as t (t.id)}<button class="to" onclick={() => look(t)}>{#if t.type === "color"}<i style:background={String(t.value)}></i>{/if}<span>{shownName(t.name)}</span></button>{:else}<p class="hint">No name has that in it.</p>{/each}</div>
    {:else}<div class="parts">{#each PARTS as [id, name, icon]}{#if id !== "others" || counts.get(id)}<button class="to" aria-current={styler.part === id} onclick={() => { styler.part = id; detail = false; renaming = removing = false; }}><Icon name={icon} />{name}<small>{counts.get(id) ?? 0}</small></button>{/if}{/each}</div>{/if}
    <div class="new">{#if naming}<form onsubmit={(e) => { e.preventDefault(); make(); }}><label class="field"><!-- svelte-ignore a11y_autofocus --><input autofocus aria-label="New name" placeholder="Brand / Button / Glow" bind:value={newName} /></label>
        <label class="field"><select aria-label="What it holds" bind:value={newType}><option value="color">A colour</option><option value="number">A number</option><option value="words">Letters</option><option value="shadow">A shadow</option></select></label><div class="row"><button class="btn main" disabled={!newName.trim()}>Add</button><button type="button" class="btn" onclick={() => (naming = false)}>Cancel</button></div></form>
      {:else}<button class="btn" onclick={() => (naming = true)}><Icon name="plus" />New name</button><p class="hint">Use / for groups: Brand / Button / Glow.</p>{/if}</div>
  </nav>

  <div class="card middle">
    <header><h3>{PARTS.find(([id]) => id === styler.part)![1]}</h3><p>{{ palette: "The real colours. Change the 500 and the other nine follow, unless you changed them by hand.", jobs: "Designs use these names, so light and dark both work without drawing twice.", words: "Font, size, weight and spacing travel together under one name.", space: "The gaps between things and inside them.", corners: "From square to fully round.", lines: "How thick an outline is.", shadows: "How high something sits above the page.", movement: "How things come in, answer and go.", icons: "How every icon you add starts out.", logo: "One for light pages and one for dark ones.", elements: "What the Library's elements are made from. Each points at a name above.", others: "Names you made, and those a design had before it had a style." }[styler.part]}</p></header>
    {#if styler.part === "palette"}
      <div class="ramps">{#each RAMPS as r}<div class="rampline"><b>{r}<small>{String(by.get(shade(r, 500))?.value ?? "")}</small></b>{#each STEPS as n}{@const t = by.get(shade(r, n))}{#if t}<button class:on={now?.id === t.id} aria-label="{r} {n}, {t.value}" style:background={String(t.value)} style:color={on(String(t.value))} onclick={() => look(t)}>{n}{#if t.own}<em title="Changed by hand"></em>{/if}</button>{:else}<span></span>{/if}{/each}</div>{/each}</div>
    {:else if styler.part === "jobs"}
      <div class="heads"><span></span><b><Icon name="sun" />Light</b><b><Icon name="moon" />Dark</b></div>{#each JOBS as g}{@render table(here.filter((t) => groupOf(t.name) === g), g)}{/each}
    {:else if styler.part === "elements"}
      {#each [...new Set(here.map((t) => t.name.split("/")[1]))] as g}{@render table(here.filter((t) => t.name.split("/")[1] === g), g)}{/each}
    {:else if styler.part === "words"}
      {#each here as t (t.id)}{@const v = t.value as Letters}<button class="word" class:on={now?.id === t.id} onclick={() => look(t)}><span>{last(t.name)}{#if t.own}<em title="Changed by hand"></em>{/if}</span><b style:font="{v.fontWeight} {Math.min(44, v.fontSize)}px/{v.lineHeight} {v.font ? `'${v.font}',` : t.id === 'words-code' ? 'ui-monospace,' : ''} system-ui" style:letter-spacing="{v.letterSpacing ?? 0}px">{{ "words-button": "Reserve", "words-label": "Your name", "words-caption": "Kitchen closes at ten", "words-code": "table.reserve(2)" }[t.id] ?? "We will light the candle for you"}</b><small>{tell(t)}</small></button>{/each}
    {:else if styler.part === "icons"}
      <div class="form"><label class="field"><span>Style</span><select aria-label="Style of icons" value={s.icons.style} onchange={(e) => styler.choose({ icons: { ...s.icons, style: e.currentTarget.value } })}>{#each STYLES as [id, name]}<option value={id}>{name}</option>{/each}</select></label>
        <label class="field"><span>Weight</span><select aria-label="Weight of icons" value={s.icons.weight} onchange={(e) => styler.choose({ icons: { ...s.icons, weight: e.currentTarget.value } })}><option value="thin">Thin</option><option value="regular">Regular</option><option value="bold">Bold</option></select></label>
        <label class="field"><span>Corners</span><select aria-label="Corners of icons" value={s.icons.corners} onchange={(e) => styler.choose({ icons: { ...s.icons, corners: e.currentTarget.value } })}><option value="round">Round</option><option value="sharp">Sharp</option></select></label>
        <p class="hint">Their colours are Text / Strong and the second colour. The main colour is used when an icon can be pressed.</p></div>
    {:else if styler.part === "logo"}
      <div class="logos">{#each [[false, s.logos?.[0], "On light pages", "#FFFFFF"], [true, s.logoDark, "On dark pages", "#11131C"]] as const as [dark, pic, name, back]}<div><span style:background={back}>{#if pic}<img src="data:{pic.type};base64,{pic.data}" alt={name} />{:else}<Icon name="image" />{/if}</span><b>{name}</b><div class="row wrap"><button class="btn" onclick={() => logo(dark)}>{pic ? "Change" : "Add"}</button>{#if pic}<button class="btn" onclick={() => { let id = ""; editor.change((d) => { id = addLogo(d, clone(pic)); }); editor.styling = false; editor.select([id]); }}>Put it on the design</button><button class="btn" onclick={() => styler.choose(dark ? { logoDark: undefined } : { logos: undefined })}>Remove</button>{/if}</div></div>{/each}</div>
    {:else if styler.part === "movement"}
      <div class="form moves">
        <div class="move"><Moves id={s.moves.arrive || "none"} /><label class="field"><span>Arrive</span><select aria-label="How things arrive" value={s.moves.arrive ?? ""} onchange={(e) => moves({ arrive: e.currentTarget.value || undefined })}><option value="">As the style says</option>{#each ALIVE.filter((a) => a.group === "Comes in" && !a.writes && !a.parts) as a}<option value={a.id}>{a.name}</option>{/each}</select></label></div>
        <div class="move"><Moves id={s.moves.rest || "none"} /><label class="field"><span>At rest</span><select aria-label="What buttons do at rest" value={s.moves.rest ?? ""} onchange={(e) => moves({ rest: e.currentTarget.value || undefined })}><option value="">Nothing</option>{#each ALIVE.filter((a) => a.group === "Around people") as a}<option value={a.id}>{a.name}</option>{/each}</select></label></div>
        <div class="move"><Moves id={s.moves.leave || "none"} /><label class="field"><span>Leave</span><select aria-label="How things leave" value={s.moves.leave ?? ""} onchange={(e) => moves({ leave: e.currentTarget.value || undefined })}><option value="">As the style says</option>{#each LEAVES as a}<option value={a.id}>{a.name}</option>{/each}</select></label></div>
        <div class="row">{#each here as t (t.id)}<NumberField label={last(t.name).split(",")[0]} name={t.name} min={0} max={5000} value={Number(t.value)} set={(value) => styler.token(t.id, { value })} />{/each}</div>
        <h4>Personality</h4><label class="field"><span>Like someone</span><select aria-label="Personality" value={s.moves.personality?.preset ?? ""} onchange={(e) => moves({ personality: e.currentTarget.value ? { preset: e.currentTarget.value } : undefined })}><option value="">Even</option>{#each Object.keys(PRESETS) as p}<option value={p}>{p[0].toUpperCase() + p.slice(1)}</option>{/each}</select></label>
        {#each SLIDERS as [key, name]}<label class="row"><span class="sl">{name}</span><input type="range" min="0" max="1" step="0.01" aria-label={name} value={sliders(s.moves.personality)[key]} oninput={(e) => moves({ personality: { ...s.moves.personality, [key]: +e.currentTarget.value } })} /></label>{/each}
        <p class="hint">Shared by what lives in this project, unless it has one of its own.</p>
        <button class="btn" onclick={() => { const st = styler.sheet.style; history.keep("Before the new movement"); editor.changeAll((d) => giveMoves(d, st)); editor.say("What was still in this design moves now. Press Play to see it."); }}><Icon name="life" />Give this design these movements</button></div>
    {:else}
      <div class="tiles">{#each here as t (t.id)}<button class:on={now?.id === t.id} onclick={() => look(t)}>
        <span class={styler.part}>{#if t.type === "color"}<i style:background={String(t.value)}></i>{:else if t.type === "words"}<i class="ag">Ag</i>{:else if styler.part === "space"}<i style:width="{Math.min(64, Number(t.value))}px" style:height="{Math.min(56, Math.max(2, Number(t.value) * 0.8))}px"></i>{:else if styler.part === "corners"}<i style:border-top-left-radius="{Math.min(50, Number(t.value))}px"></i>{:else if styler.part === "lines"}<i style:height="{t.value}px"></i>{:else if t.type === "shadow"}{@const v = t.value as Shadow}<i style:box-shadow="{v.x}px {v.y}px {v.blur}px {v.color}"></i>{:else}<i class="ag">{t.value}</i>{/if}</span>
        <b>{last(t.name)}{#if t.own && styler.part !== "others"}<em title="Changed by hand"></em>{/if}</b><small>{t.type === "color" || t.type === "number" ? t.value : tell(t)}</small></button>{/each}</div>
    {/if}
  </div>

  {#if now && !["icons", "logo", "movement"].includes(styler.part)}
    <aside class="card" aria-label="About {shownName(now.name)}">
      <header><small>{path(now.name) || "A name of yours"}</small>{#if panels.phone}<button class="btn" onclick={() => (detail = false)}>Done</button>{/if}<h3>{last(now.name)}</h3></header>
      {#if now.type === "color"}
        <button class="big" style:background={String(now.value)} style:color={on(String(now.value))} aria-label="Change this colour" onclick={(e) => colour(e, now, false)}><b>Aa</b><span>{contrast(on(String(now.value)), String(now.value).slice(0, 7)).toFixed(1)} to 1</span></button>
        <label class="field"><input aria-label="Colour code" value={String(now.value)} spellcheck="false" onchange={(e) => { const c = readHex(e.currentTarget.value); if (c) styler.token(now.id, { value: c, of: undefined }); else e.currentTarget.value = String(now.value); }} /></label>
        <div class="row between"><span>In light</span>{@render chip(by.get(now.of ?? ""), String(now.value), (e) => point(e, now, false), "What it follows in light")}</div>
        <div class="row between"><span>In dark</span>{#if now.dark !== undefined}{@render chip(by.get(now.ofDark ?? ""), String(now.dark), (e) => (now.ofDark ? point(e, now, true) : colour(e, now, true)), "What it is in dark")}{:else}<button class="btn" onclick={() => styler.token(now.id, { dark: String(now.value) })}>Give it a dark one</button>{/if}</div>
      {:else if now.type === "words"}{@const v = now.value as Letters}
        <label class="field"><span>Font</span><select aria-label="Font" value={v.font ?? ""} onchange={(e) => { const f = e.currentTarget.value; if (f === "+") { e.currentTarget.value = v.font ?? ""; addFont(); } else letters({ font: f || undefined }); }}><option value="">The phone's own</option>{#each families as f}<option value={f}>{f}</option>{/each}<option value="+">Add a font file…</option></select></label>
        <div class="grid2"><NumberField label="Size" min={6} max={300} value={v.fontSize} set={(fontSize) => letters({ fontSize })} /><NumberField label="Line" name="Line height" min={6} value={Math.round(v.fontSize * v.lineHeight)} set={(l) => letters({ lineHeight: +(l / v.fontSize).toFixed(3) })} />
          <label class="field"><select aria-label="Weight" value={v.fontWeight} onchange={(e) => letters({ fontWeight: +e.currentTarget.value })}>{#each [[400, "Regular"], [500, "Medium"], [600, "Semibold"], [700, "Bold"], [900, "Black"]] as const as [w, n]}<option value={w}>{n}</option>{/each}</select></label><NumberField label="Apart" name="Space between letters" step={0.1} min={-20} max={60} value={v.letterSpacing ?? 0} set={(letterSpacing) => letters({ letterSpacing: letterSpacing || undefined })} /></div>
      {:else if now.type === "shadow"}{@const v = now.value as Shadow}
        <div class="grid2"><NumberField label="Across" value={v.x} set={(x) => shadow({ x })} /><NumberField label="Down" value={v.y} set={(y) => shadow({ y })} /><NumberField label="Soft" name="How soft" min={0} value={v.blur} set={(blur) => shadow({ blur })} /><label class="field"><input aria-label="Shadow colour" value={v.color} onchange={(e) => { const c = readHex(e.currentTarget.value); if (c) shadow({ color: c }); else e.currentTarget.value = v.color; }} /></label></div>
      {:else}<NumberField label="Value" min={0} max={5000} value={Number(now.value)} set={(value) => styler.token(now.id, { value, of: undefined })} />
        <div class="row between"><span>Follows</span><button class="chip" onclick={(e) => point(e, now, false)}>{now.of ? shownName(by.get(now.of)?.name ?? "") : "Nothing"}</button></div>{/if}
      {#if now.own}<button class="btn wide" onclick={() => styler.release([now.id])}><Icon name="undo" />Let the style fill it in again</button>{/if}

      <h4>What follows it</h4>
      {#if followers.layers}<p class="hint">{followers.layers === 1 ? "1 layer" : `${followers.layers} layers`} in this design</p>{/if}
      {#each followers.tokens.slice(0, 8) as t (t.id)}<button class="to soft" onclick={() => look(t)}><span>{shownName(t.name)}</span></button>{/each}{#if followers.tokens.length > 8}<p class="hint">and {followers.tokens.length - 8} more names</p>{/if}
      {#if !followers.layers && !followers.tokens.length}<p class="hint">Nothing yet. In any field that fits, type <kbd>/</kbd> and a few letters.</p>{/if}

      <h4>Change or remove</h4>
      {#if renaming}<label class="field"><!-- svelte-ignore a11y_autofocus --><input autofocus aria-label="New name for it" value={shownName(now.name)} onchange={(e) => rename(e.currentTarget.value)} onkeydown={(e) => { if (e.key === "Enter") rename(e.currentTarget.value); if (e.key === "Escape") { e.stopPropagation(); renaming = false; } }} /></label>
      {:else if removing}<p class="hint">{followers.layers + followers.tokens.length ? "What should follow instead?" : "Nothing follows it."}</p>{#if followers.layers + followers.tokens.length}<label class="field"><select aria-label="Follow this instead" bind:value={instead}><option value="">Nothing: keep how it looks now</option>{#each swaps as t (t.id)}<option value={t.id}>{shownName(t.name)}</option>{/each}</select></label>{/if}<div class="row"><button class="btn main" onclick={remove}>Take it out</button><button class="btn" onclick={() => (removing = false)}>Keep it</button></div>
      {:else}<div class="row"><button class="btn" onclick={() => (renaming = true)}><Icon name="pencil" />Rename</button><button class="btn" onclick={() => { removing = true; instead = ""; }}><Icon name="trash" />Remove</button></div><p class="hint">Renaming is safe: designs follow the value, not its name.</p>{/if}
    </aside>
  {/if}
</div>

<style>
  .adv { flex: 1; min-height: 0; display: grid; grid-template-columns: 14.5rem minmax(0, 1fr) 18.125rem; gap: 0.75rem; } .card { background: var(--dialog); border-radius: 1.25rem; box-shadow: inset 0 0 0 1px var(--line); padding: 0.875rem; overflow: auto; min-width: 0; } h3 { margin: 0; font-size: 1.125rem; } h4 { margin: 1rem 0 0.375rem; font-size: 0.875rem; } header p { margin: 2px 0 0.875rem; color: var(--muted); font-size: 0.8125rem; }
  nav { display: flex; flex-direction: column; gap: 0.625rem; } .parts, .found { flex: 1; overflow: auto; } .to { display: flex; align-items: center; gap: 0.6875rem; width: 100%; border: 0; background: none; border-radius: 0.75rem; padding: 0.5rem 0.625rem; text-align: left; color: var(--ink); min-width: 0; } .to:hover { background: var(--soft); } .to[aria-current="true"] { background: var(--softer); color: var(--bright); font-weight: 600; } .to small { margin-left: auto; color: var(--muted); font-variant-numeric: tabular-nums; } .to :global(svg) { width: 1.125rem; flex: none; color: var(--steel); } .to span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .to i { width: 1.125rem; height: 1.125rem; border-radius: 0.375rem; flex: none; box-shadow: inset 0 0 0 1px rgb(128 128 128 / 0.4); } .to.soft { background: var(--soft); margin-bottom: 0.3125rem; }
  .field :global(svg) { width: 1.0625rem; flex: none; color: var(--muted); } .full .middle { grid-column: span 2; } .row + .hint { margin-top: 0.5rem !important; } .form > .btn { display: inline-flex; align-items: center; justify-content: center; gap: 0.5rem; min-height: 2.5rem; }
  .new { display: grid; gap: 0.5rem; } .new form { display: grid; gap: 0.5rem; } .new .btn, .row .btn, .wide { display: inline-flex; align-items: center; justify-content: center; gap: 0.4375rem; } .btn :global(svg) { width: 1rem; } .wide { width: 100%; margin-top: 0.625rem; } .hint { margin: 0 0 0.5rem !important; }
  .ramps { display: grid; gap: 0.375rem; min-width: 35rem; } .middle { overflow: auto; } .rampline { display: grid; grid-template-columns: 5.75rem repeat(10, minmax(0, 1fr)); align-items: stretch; } .rampline b { align-self: center; font-size: 0.8438rem; } .rampline small { display: block; font-weight: 400; color: var(--muted); font-size: 0.75rem; } .rampline button { position: relative; border: 0; height: 2.875rem; padding: 0; font-size: 0.7812rem; font-weight: 600; } .rampline button:nth-child(2) { border-radius: 0.6875rem 0 0 0.6875rem; } .rampline button:last-child { border-radius: 0 0.6875rem 0.6875rem 0; } .rampline .on { outline: 2.5px solid var(--accent); outline-offset: 1px; z-index: 1; border-radius: 0.625rem !important; }
  em { display: inline-block; width: 0.4375rem; height: 0.4375rem; border-radius: 50%; background: var(--accent); margin-left: 0.4375rem; vertical-align: middle; } .rampline em { position: absolute; top: 0.3125rem; right: 0.3125rem; margin: 0; box-shadow: 0 0 0 1.5px #fff; }
  .heads, .line { display: grid; grid-template-columns: minmax(6.25rem, 1fr) minmax(0, 1.2fr) minmax(0, 1.2fr); gap: 0.625rem; align-items: center; } .heads b { display: flex; gap: 0.4375rem; align-items: center; font-weight: 600; color: var(--muted); font-size: 0.8125rem; } .heads :global(svg) { width: 1rem; } .line { padding: 2px 0.25rem 2px 0.625rem; border-radius: 0.75rem; } .line:hover, .line.on { background: var(--soft); } .n { border: 0; background: none; text-align: left; padding: 0.4375rem 0; } .table h4 { margin-top: 0.75rem; } .much { color: var(--muted); font-size: 0.8125rem; }
  .chip { display: inline-flex; align-items: center; gap: 0.5rem; border: 0; border-radius: 0.625rem; background: var(--softer); color: var(--part); font-weight: 600; font-size: 0.8125rem; padding: 0.3125rem 0.6875rem 0.3125rem 0.4375rem; justify-self: start; max-width: 100%; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-height: 1.875rem; } .chip:hover { filter: brightness(1.15); } .chip i { width: 1.0625rem; height: 1.0625rem; flex: none; border-radius: 0.375rem; box-shadow: inset 0 0 0 1px rgb(128 128 128 / 0.45); } .chip.real { color: var(--bright); background: var(--soft); } .chip:not(:has(i)) { padding-left: 0.6875rem; }
  .word { display: grid; grid-template-columns: 7.375rem minmax(0, 1fr) 3.875rem; align-items: center; gap: 0.75rem; width: 100%; text-align: left; border: 0; background: none; padding: 0.4375rem 0.625rem; border-radius: 0.8125rem; } .word:hover, .word.on { background: var(--soft); } .word b { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; padding: 2px 0; } .word span, .word small { color: var(--muted); font-size: 0.8125rem; } .word small { text-align: right; }
  .tiles { display: grid; grid-template-columns: repeat(auto-fill, minmax(7.75rem, 1fr)); gap: 0.625rem; } .tiles button { border: 0; background: var(--soft); border-radius: 1rem; padding: 0 0 0.6875rem; display: grid; justify-items: center; gap: 1px; overflow: clip; } .tiles .on { outline: 2px solid var(--accent); } .tiles small { color: var(--muted); font-size: 0.7812rem; } .tiles span { width: 100%; height: 5.5rem; display: grid; place-items: center; margin-bottom: 0.5rem; background: var(--field); } .tiles i { width: 2.875rem; height: 2.875rem; border-radius: 0.75rem; display: block; } .tiles .space i { background: var(--accent); border-radius: 0.1875rem; } .tiles .corners i { border: 2.5px solid var(--accent); border-right: 0; border-bottom: 0; border-radius: 0; } .tiles .lines i { width: 4.375rem; background: var(--accent); border-radius: 2px; } .tiles .shadows { background: #f3f4f9; } .tiles .shadows i { width: 3.625rem; height: 2.375rem; background: #fff; } .tiles .ag { font: 700 1.3125rem var(--head); color: var(--bright); display: grid; place-items: center; width: auto; }
  .form { display: grid; gap: 0.625rem; max-width: 26.875rem; } .move { display: flex; align-items: center; gap: 0.75rem; } .move .field { flex: 1; } .sl { width: 5.75rem; } .logos { display: grid; grid-template-columns: 1fr 1fr; gap: 0.875rem; max-width: 32.5rem; } .logos > div { display: grid; gap: 0.5625rem; } .logos span { height: 8.125rem; border-radius: 1.0625rem; box-shadow: inset 0 0 0 1px var(--line); display: grid; place-items: center; color: #8a84a0; } .logos img { max-width: 78%; max-height: 4.875rem; } .logos span :global(svg) { width: 2.75rem; height: 2.75rem; }
  aside header { margin-bottom: 0.625rem; } aside header small { color: var(--muted); } .big { display: flex; justify-content: space-between; align-items: end; width: 100%; height: 5.25rem; border: 0; border-radius: 1rem; padding: 0.75rem 0.875rem; margin-bottom: 0.5rem; box-shadow: inset 0 0 0 1px rgb(128 128 128 / 0.3); } .big b { color: inherit; } .between { justify-content: space-between; margin-top: 0.5rem; } .field + .field, .field + .grid2 { margin-top: 0.5rem; }
  @media (max-width: 1180px) and (min-width: 861px) { .adv { grid-template-columns: 11.875rem minmax(0, 1fr) 15.625rem; } }
  @media (max-width: 860px) { .adv { display: flex; flex-direction: column; gap: 0.5rem; } .card { flex: none; overflow: visible; } .parts { display: flex; gap: 0.375rem; overflow-x: auto; flex: none; } .parts .to { width: auto; flex: none; white-space: nowrap; min-height: 2.75rem; background: var(--soft); } .middle { overflow-x: auto; } aside { display: none; } .detail aside { display: block; position: absolute; inset: auto 0 0; max-height: 74%; overflow: auto; border-radius: 1.625rem 1.625rem 0 0; z-index: 3; box-shadow: var(--shadow), 0 0 0 1px var(--line); } .word { grid-template-columns: 5.5rem minmax(0, 1fr) 3.375rem; } .n, .chip, .btn { min-height: 2.75rem; } aside header { display: grid; grid-template-columns: 1fr auto; } }
</style>
