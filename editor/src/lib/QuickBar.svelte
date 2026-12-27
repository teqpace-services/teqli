<script lang="ts">
  import { ALIVE, enliven, lifeName } from "./alive";
  import { asks } from "./asks.svelte";
  import { claude } from "./claude";
  import { instanceOf, outermost } from "./compose";
  import { editor } from "./editor.svelte";
  import { kindOf, KINDS } from "./elements";
  import { pickFiles } from "./files";
  import Icon, { type IconName } from "./Icon.svelte";
  import { LOOKS } from "./looks";
  import { boxOf, find, holds, type Look, readableOn, union, withParts } from "./model";
  import { panels } from "./panels.svelte";
  import { STYLES } from "./teqons";

  /** The few things people reach for most, right beside what's selected. */
  const { life }: { life: () => void } = $props();
  let wide = $state(300), open = $state("");
  const n = $derived(editor.one);
  const look = $derived(editor.selected[0]?.look);
  const copy = $derived(!!n && !!instanceOf(editor.doc, n) && instanceOf(editor.doc, n) !== n);
  const kind = $derived(!n ? "many" : n.element ? "element" : n.look.icon ? "icon" : n.look.mesh ? "soft" : n.type === "text" ? "words" : n.type === "image" ? "picture" : n.type === "frame" ? "frame" : n.type === "group" ? "group" : "shape");
  const shown = $derived(editor.selected.length > 0 && !editor.busy && editor.tool === "select" && !editor.points && !asks.on && !asks.open);
  const set = (patch: Partial<Look>) => editor.set(patch);
  $effect(() => { void editor.selection.join(); open = ""; });
  $effect(() => { if (editor.writing) open = "words"; });

  const HIGH = 42;
  /** Above the selection, below it, or inside when it fills the view: wherever it covers least. */
  const place = $derived.by(() => {
    const b = union(editor.selected.map(boxOf));
    if (!b) return null;
    const z = editor.zoom, { x: px, y: py } = editor.pan, { l, r, t, b: foot } = editor.room;
    const left = b.x * z + px, top = b.y * z + py, right = left + b.width * z, bottom = top + b.height * z;
    const W = panels.area.width, H = panels.area.height, low = t + (editor.bare ? 10 : 8), high = H - foot - (editor.bare ? 66 : 8);
    if (right < l || left > W - r || bottom < t || top > H - foot) return null;
    const x = Math.max(l + 10, Math.min((left + right) / 2 - wide / 2, W - r - wide - 10));
    const mine = new Set(withParts(editor.doc, editor.selection).map((o) => o.id));
    const covers = (y: number) => {
      let sum = 0;
      for (const o of editor.doc.nodes ?? []) {
        if (mine.has(o.id) || o.element || holds(o) || o.look.opacity === 0) continue;
        const k = boxOf(o), ox = k.x * z + px, oy = k.y * z + py;
        if (ox <= left && oy <= top && ox + k.width * z >= right && oy + k.height * z >= bottom) continue; // what it sits on
        sum += Math.max(0, Math.min(ox + k.width * z, x + wide) - Math.max(ox, x)) * Math.max(0, Math.min(oy + k.height * z, y + HIGH) - Math.max(oy, y));
      }
      return sum;
    };
    // The words box opens downwards, so the bar moves under what is being written.
    if (open === "words" && bottom + 130 < high) return { x: Math.round(x), y: Math.round(bottom + 16), down: true };
    const spots = [top - HIGH - (n ? 42 : 14), bottom + 16].filter((y) => y >= low && y + HIGH <= high);
    const y = spots.sort((p, q) => covers(p) - covers(q))[0] ?? Math.max(low, Math.min(bottom - HIGH - 14, high - HIGH));
    return { x: Math.round(x), y: Math.round(y), down: y + HIGH + 250 < H };
  });

  function colour(e: MouseEvent & { currentTarget: HTMLElement }, label: string, prop: "fill" | "stroke" | "textColor", kinds = false) {
    const r = e.currentTarget.getBoundingClientRect(), id = n?.id;
    open = "";
    editor.picking = {
      label, x: r.left - 20, y: place!.down ? r.bottom + 14 : r.top - 440, value: () => editor.selected[0]?.look[prop] ?? (prop === "fill" ? editor.selected[0]?.look.gradient?.stops[0].color.slice(0, 7) : undefined),
      set: (v) => set(prop === "fill" ? { fill: v, gradient: undefined } : prop === "stroke" ? { stroke: v, ...(kind === "icon" ? {} : { strokeWidth: look?.strokeWidth || 2 }) } : { textColor: v }),
      ...(kinds && id ? { kinds: fills(id) } : {}),
    };
  }
  function fills(id: string) {
    const k = find(editor.doc, id)!.look;
    return [
      { id: "plain" as const, name: "One colour", on: !k.gradient, run: () => editor.set({ gradient: undefined, fill: k.fill ?? k.gradient?.stops[0].color.slice(0, 7) ?? "#FF7A5C" }, [id]) },
      { id: "gradient" as const, name: "A gradient", on: !!k.gradient, run: () => { if (!k.gradient) editor.set({ gradient: { type: "linear", angle: 90, stops: [{ at: 0, color: (k.fill ?? "#FF7A5C").slice(0, 7) }, { at: 1, color: "#011B33" }] } }, [id]); editor.openLook(); } },
      { id: "soft" as const, name: "Soft colours", on: false, run: () => { editor.softColours(id); editor.openLook(); } },
      { id: "picture" as const, name: "A picture", on: false, run: async () => { try { const [f] = await pickFiles("image/png,image/jpeg,image/webp,image/gif"); if (f) await editor.pictureFill(id, f); } catch (e) { editor.say(String((e as Error).message ?? e)); } } },
    ];
  }
  const lives = $derived(n ? lifeName(n) : "");
  const rounds: [string, number][] = $derived(look ? [["Sharp", 0], ["A little", Math.round(Math.min(look.width, look.height) * 0.12)], ["Soft", Math.round(Math.min(look.width, look.height) * 0.25)], ["Round", Math.round(Math.min(look.width, look.height) / 2)]] : []);
  const roundName = $derived([...rounds].sort((a, b) => Math.abs(a[1] - (look?.cornerRadius ?? 0)) - Math.abs(b[1] - (look?.cornerRadius ?? 0)))[0]?.[0] ?? "Round");
  const bold = $derived((look?.fontWeight ?? 400) >= 600);
  const fonts = $derived([...new Set([...(editor.doc.fonts ?? []).map((f) => f.family), ...(look?.font ? [look.font] : [])])]);
  const focus = $derived(look?.focus ?? [0.5, 0.5]);
  const aligned = $derived(look?.align ?? "center");
  function words(text: string) { set(n!.type === "text" ? { text } : { ...(look!.textColor ? {} : { textColor: readableOn(look!.fill), fontWeight: 600 }), text: text || undefined }); }
  function flow(to: "" | "row" | "column") {
    const id = n!.id;
    if (to && !n!.layout) editor.addLayout();
    editor.change((d) => { const x = find(d, id)!; if (!to) delete x.layout; else x.layout!.direction = to; });
  }
  function oneByOne() {
    const p = ALIVE.find((a) => a.id === "slide-up")!, tops = outermost(editor.doc, editor.selection).map((x) => x.id);
    editor.change((d) => tops.forEach((id, i) => enliven(d, id, p, i)));
    editor.say("They come in one after the other. Press Play to see it.");
  }
  async function swap() { try { const [f] = await pickFiles("image/png,image/jpeg,image/webp,image/gif"); if (f) await editor.replaceImage(n!.id, f); } catch (e) { editor.say(String((e as Error).message ?? e)); } }
  const more = (e: MouseEvent & { currentTarget: HTMLElement }) => { const r = e.currentTarget.getBoundingClientRect(); open = ""; editor.menuAt = { x: r.left, y: r.bottom + 10, under: [] }; };
</script>

<svelte:window onpointerdown={(e) => { if (open && !(e.target as Element).closest?.(".quick")) { open = ""; editor.writing = false; } }} onkeydowncapture={(e) => { if (e.key === "Escape" && open) { open = ""; editor.writing = false; e.stopImmediatePropagation(); } }} />

{#snippet act(icon: IconName, name: string, run: () => unknown, on = false)}<button class="b" class:on aria-pressed={on || undefined} aria-label={name} title={name} onclick={run}><Icon name={icon} /></button>{/snippet}
{#snippet drop(id: string, name: string, label: string)}<button class="t" class:on={open === id} aria-expanded={open === id} aria-label="{label}: {name}" title={label} onclick={() => (open = open === id ? "" : id)}>{name}<Icon name="caret" /></button>{/snippet}
{#snippet dot(label: string, value: string | undefined, go: (e: MouseEvent & { currentTarget: HTMLElement }) => void)}<button class="b" aria-label={label} title={label} onclick={go}><i class="dot" class:none={!value} style:background={value}></i></button>{/snippet}
{#snippet one(name: string, on: boolean, run: () => unknown, style = "")}<button role="menuitemradio" aria-checked={on} {style} onclick={() => { run(); open = ""; }}>{name}{#if on}<Icon name="check" />{/if}</button>{/snippet}
{#snippet alive()}<hr /><button class="t life" class:still={!lives} aria-label="Its life: {lives || 'still'}" title="How it lives" onclick={life}><i></i>{lives || "Bring to life"}</button><hr />{/snippet}

{#if shown && look && place}
  <div class="quick" class:up={!place.down} role="toolbar" aria-label="For what's selected" bind:clientWidth={wide} style:left="{place.x}px" style:top="{place.y}px">
    {#if kind === "many"}
      {@render act("left", "Line up on the left", () => editor.align("left"))}{@render act("center", "Line up in the middle", () => editor.align("center"))}{@render act("middle", "Line up side by side", () => editor.align("middle"))}
      {#if editor.selected.length > 2}{@render act("spreadX", "Even gaps, side to side", () => editor.distribute("x"))}{@render act("spreadY", "Even gaps, up and down", () => editor.distribute("y"))}{/if}
      <hr />{@render act("group", "Group", () => editor.group("group"))}
      <button class="t life" onclick={oneByOne}><i></i>One after the other</button><hr />
    {:else if kind === "element"}
      {@render act("pencil", "Change what it says", () => editor.write())}{@render act("eye", "See every state", () => (editor.library = { page: KINDS.find((k) => k.id === n!.element!.kind && k.group === "Elements")?.id ?? (kindOf(n!.element!.kind)?.group === "Answers" ? "moves" : "loaders") }))}{@render alive()}
    {:else if kind === "words"}
      {#if !editor.simple || fonts.length}{@render drop("font", (look.font ?? "Plain").slice(0, 16), "Letters")}{/if}{@render drop("size", String(look.fontSize ?? 16), "Size")}
      {@render act("bold", "Bold", () => set({ fontWeight: bold ? 400 : 700 }), bold)}
      {@render act(aligned === "left" ? "textLeft" : aligned === "right" ? "textRight" : "textCenter", "Line the words up", () => set({ align: aligned === "center" ? "left" : aligned === "left" ? "right" : undefined }))}
      {@render dot("Colour of the words", look.textColor ?? "#1D1B29", (e) => colour(e, "Words", "textColor"))}
      {#if editor.simple}{@render act("text", "Change the words", () => (open === "words" ? (open = "") : editor.write()), open === "words")}{/if}
      {@render alive()}
    {:else if kind === "picture"}
      {@render act("swap", "Swap the picture", swap)}{@render act("crop", "Crop", () => (open = open === "crop" ? "" : "crop"), open === "crop")}{@render act("drop", "Cut out the subject", () => (editor.cutting = n!.id))}
      {@render drop("looks", "Looks", "Colours of the picture")}{@render alive()}
    {:else if kind === "icon"}
      {@render act("swap", "Swap the icon", () => { editor.bare = false; editor.drawer = "insert"; editor.shelf = "icons"; panels.fold("drawer", false); setTimeout(() => (document.querySelector('[aria-label="Search the library"]') as HTMLElement | null)?.focus(), 60); })}
      {@render dot("Main colour", look.fill, (e) => colour(e, "Main", "fill"))}{@render dot("Accent colour", look.stroke, (e) => colour(e, "Accent", "stroke"))}
      {@render drop("style", STYLES.find(([id]) => id === look.icon!.style)?.[1] ?? "Style", "Style of the icon")}{@render alive()}
    {:else if kind === "frame" && !copy}
      {#if !editor.simple && !n!.instance}{@render act("free", "Place things by hand", () => flow(""), !n!.layout)}{@render act("row", "In a row", () => flow("row"), n!.layout?.direction === "row")}{@render act("column", "In a column", () => flow("column"), n!.layout?.direction === "column")}
        {#if n!.layout}{@render drop("gap", `Gap ${n!.layout.gap}`, "Gap between things")}{/if}<hr />{/if}
      {@render dot("Fill", look.gradient ? `linear-gradient(90deg, ${look.gradient.stops.map((s) => s.color).join()})` : look.fill, (e) => colour(e, "Fill", "fill", !editor.simple))}{@render alive()}
    {:else if kind === "group" || kind === "soft"}
      {#if kind === "group" && !n!.instance && !n!.component}{@render act("ungroup", "Take the group apart", () => editor.ungroup())}{/if}{@render alive()}
    {:else}
      {@render dot("Fill", look.gradient ? `linear-gradient(90deg, ${look.gradient.stops.map((s) => s.color).join()})` : look.fill, (e) => colour(e, "Fill", "fill", !copy))}
      <button class="b" aria-label="Outline" title="Outline" onclick={(e) => colour(e, "Outline", "stroke")}><i class="ring" class:none={!look.stroke} style:border-color={look.stroke}></i></button>
      {@render act("text", "Words on it", () => (open === "words" ? (open = "") : editor.write()), open === "words")}
      {#if n!.type === "rect"}{@render drop("round", roundName, "Corners")}{/if}{@render alive()}
    {/if}
    {#if kind !== "many" && !copy}{@render act("copy", "Make another", editor.duplicate)}{/if}
    {#if claude}{@render act("comment", "Comment for Claude", () => asks.picked())}{/if}
    {@render act("more", "More", more as () => void)}

    {#if open === "words" && n}
      <div class="pop words">
        <textarea id={editor.simple || editor.bare || editor.panel !== "design" || panels.places.look.folded ? "node-text" : "quick-text"} rows="2" aria-label="Words" placeholder="Type the words" value={look.text ?? ""} oninput={(e) => words(e.currentTarget.value)}></textarea></div>
    {:else if open === "font"}
      <div class="pop" role="menu" aria-label="Letters">{@render one("Plain", !look.font, () => set({ font: undefined }))}{#each fonts as f}{@render one(f, look.font === f, () => set({ font: f }), `font-family:"${f}"`)}{/each}</div>
    {:else if open === "size"}
      <div class="pop slim" role="menu" aria-label="Size">{#each [12, 14, 16, 20, 24, 32, 48, 64, 96] as s}{@render one(String(s), look.fontSize === s, () => set({ fontSize: s }))}{/each}</div>
    {:else if open === "round"}
      <div class="pop" role="menu" aria-label="Corners">{#each rounds as [name, r]}{@render one(name, roundName === name, () => set({ cornerRadius: r }))}{/each}</div>
    {:else if open === "gap" && n?.layout}
      <div class="pop pad"><label>Gap<input type="range" min="0" max="80" aria-label="Gap" value={n.layout.gap} oninput={(e) => { const gap = +e.currentTarget.value, id = n!.id; editor.change((d) => { find(d, id)!.layout!.gap = gap; }, "gap"); }} /></label></div>
    {:else if open === "style"}
      <div class="pop" role="menu" aria-label="Style">{#each STYLES as [id, name]}{@render one(name, look.icon?.style === id, () => editor.changeIcon(n!.id, { style: id }))}{/each}</div>
    {:else if open === "looks"}
      <div class="pop" role="menu" aria-label="Looks">{#each LOOKS as [name, a]}{@render one(name, JSON.stringify(look.adjust ?? null) === JSON.stringify(a), () => set({ adjust: a ? { ...a } : undefined }))}{/each}</div>
    {:else if open === "crop"}
      <div class="pop pad">
        <label>Across<input type="range" min="0" max="1" step="0.01" aria-label="Move the picture across" value={focus[0]} oninput={(e) => set({ fit: "cover", focus: [+e.currentTarget.value, focus[1]] })} /></label>
        <label>Down<input type="range" min="0" max="1" step="0.01" aria-label="Move the picture down" value={focus[1]} oninput={(e) => set({ fit: "cover", focus: [focus[0], +e.currentTarget.value] })} /></label>
        <label>Closer<input type="range" min="1" max="5" step="0.01" aria-label="Zoom into the picture" value={look.imageZoom ?? 1} oninput={(e) => set({ fit: "cover", imageZoom: +e.currentTarget.value === 1 ? undefined : +e.currentTarget.value })} /></label></div>
    {/if}
  </div>
{/if}

<style>
  .quick { position: absolute; z-index: 2; display: flex; align-items: center; gap: 2px; height: 2.625rem; padding: 0.3125rem; width: max-content; border-radius: 1rem; background: var(--dialog); box-shadow: 0 0 0 1px var(--field-line), var(--shadow); animation: in 0.14s ease-out; }
  @keyframes in { from { opacity: 0; transform: translateY(0.3125rem); } }
  .quick > button { border: 0; background: none; height: 2rem; border-radius: 0.6875rem; color: var(--ink); display: flex; align-items: center; justify-content: center; white-space: nowrap; transition: background 0.12s; }
  .quick > button:hover { background: var(--soft); color: var(--bright); }
  .quick > .on { background: var(--softer); color: var(--bright); }
  .b { width: 2.25rem; padding: 0; } .b :global(svg) { width: 1.1875rem; height: 1.1875rem; }
  .t { gap: 0.3125rem; padding: 0 0.5625rem; font-weight: 600; font-size: 0.8438rem; } .t :global(svg) { width: 0.875rem; height: 0.875rem; color: var(--muted); }
  hr { border: 0; width: 1px; height: 1.25rem; background: var(--line); margin: 0 0.1875rem; flex: none; }
  .dot, .ring { display: block; width: 1.3125rem; height: 1.3125rem; border-radius: 50%; box-shadow: inset 0 0 0 1px rgb(128 110 140 / 0.5); }
  .dot.none { background: linear-gradient(135deg, transparent 47%, var(--danger) 47% 53%, transparent 53%), var(--field); }
  .ring { border: 0.2188rem solid; } .ring.none { border-color: var(--softer); }
  .life i { width: 0.5rem; height: 0.5rem; margin: 0 0.1875rem; border-radius: 50%; background: var(--accent); box-shadow: 0 0 0 0.1875rem var(--glow); }
  .life.still i { background: var(--steel); box-shadow: none; }
  .pop { position: absolute; top: calc(100% + 0.5rem); left: 0; min-width: 10rem; max-height: 16.375rem; overflow: auto; padding: 0.375rem; border-radius: 1rem; background: var(--dialog); box-shadow: 0 0 0 1px var(--field-line), var(--shadow); }
  .up .pop { top: auto; bottom: calc(100% + 0.5rem); }
  .pop.slim { min-width: 5.25rem; left: 4.375rem; }
  .pop button { display: flex; align-items: center; justify-content: space-between; gap: 0.875rem; width: 100%; border: 0; background: none; border-radius: 0.625rem; padding: 0.375rem 0.625rem; text-align: left; color: var(--bright); }
  .pop button:hover { background: var(--soft); }
  .pop :global(svg) { width: 1rem; height: 1rem; color: var(--accent); }
  .pad { display: grid; gap: 0.25rem; width: 15.625rem; padding: 0.625rem 0.875rem; }
  .pad label { display: flex; align-items: center; gap: 0.625rem; white-space: nowrap; } .pad input { flex: 1; }
  .words { width: 16.875rem; padding: 0.5rem; } .words textarea { display: block; min-height: 4rem; }
</style>
