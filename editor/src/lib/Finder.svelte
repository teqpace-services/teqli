<script lang="ts" module>
  const KEY = "teqli.recent";
</script>

<script lang="ts">
  import { onMount } from "svelte";
  import { ALIVE, canStagger, canWrite, enliven } from "./alive";
  import { type Command, usable } from "./commands";
  import { instanceOf } from "./compose";
  import { editor } from "./editor.svelte";
  import Icon, { type IconName } from "./Icon.svelte";
  import { seen } from "./look";
  import { type Doc, holderOf, type TeqNode } from "./model";
  import Moves from "./Moves.svelte";
  import { TEMPLATES } from "./template-list";
  import { build, SIZES } from "./templates";
  import { DEFAULT_COLOURS, loadTeqons } from "./teqons";
  import Thumb from "./Thumb.svelte";
  import { keyText } from "./tools";

  const { all, load }: { all: Command[]; load: (doc: Doc) => void } = $props();
  interface Found { id: string; name: string; kind: Kind; hint?: string; keys?: string; icon?: IconName; moves?: string; node?: TeqNode; teqon?: string; colour?: string; run: () => unknown }
  const KINDS = ["All", "Actions", "Life", "Layers", "Icons", "Templates"] as const;
  type Kind = (typeof KINDS)[number];

  let query = $state(""), kind = $state<Kind>("All"), at = $state(0);
  let library = $state.raw<Awaited<ReturnType<typeof loadTeqons>> | null>(null);
  let box: HTMLElement, field: HTMLInputElement;
  let recent: string[] = [];
  try { recent = JSON.parse(localStorage.getItem(KEY) ?? "[]"); } catch { /* none kept */ }
  onMount(() => { const was = document.activeElement as HTMLElement | null; field.focus(); loadTeqons().then((l) => (library = l), () => {}); return () => was?.focus?.(); });

  const words = $derived(query.trim().toLowerCase().split(/\s+/).filter(Boolean));
  /** 0 when it doesn't match; higher when what was typed starts the name, or a word in it. */
  function score(name: string, more = "") {
    const n = name.toLowerCase(), t = `${n} ${more}`.toLowerCase();
    if (!words.every((w) => t.includes(w))) return 0;
    const q = words.join(" ");
    return n === q ? 9 : n.startsWith(q) ? 6 : new RegExp(`\\b${words[0]?.replace(/\W/g, "\\$&")}`).test(n) ? 4 : n.includes(q) ? 3 : 1;
  }
  const best = <T,>(list: T[], of: (t: T) => number) => list.map((t) => [of(t), t] as const).filter(([s]) => s).sort((a, b) => b[0] - a[0]);

  const found = $derived.by(() => {
    const out: [number, Found][] = [], q = words.length > 0, want = (k: Kind) => kind === "All" || kind === k;
    const usual = all.filter(usable);
    const one = editor.one && (!instanceOf(editor.doc, editor.one) ? editor.one : null);
    const hex = query.trim().match(/^#?([0-9a-f]{6}|[0-9a-f]{3})$/i);
    if (hex && editor.selected.length && want("Actions")) {
      const v = `#${hex[1].length === 3 ? [...hex[1]].map((x) => x + x).join("") : hex[1]}`.toUpperCase(), text = editor.selected.every((n) => n.type === "text");
      out.push([10, { id: "colour", name: `Make it ${v}`, kind: "Actions", colour: v, run: () => editor.set(text ? { textColor: v } : { fill: v, gradient: undefined }) }]);
    }
    if (want("Actions")) {
      const list = q ? best(usual, (c) => score(c.name, c.words)) : kind === "Actions" ? usual.map((c) => [1, c] as const) : [...recent.map((id) => usual.find((c) => c.id === id)), ...["duplicate", "style", "template", "share", "insert", "play", "png"].map((id) => usual.find((c) => c.id === id))].filter((c, i, l): c is Command => !!c && l.indexOf(c) === i).slice(0, 7).map((c) => [1, c] as const);
      out.push(...list.slice(0, kind === "All" ? 7 : 99).map(([s, c]): [number, Found] => [s + 0.3, { id: c.id, name: c.name, kind: "Actions", hint: c.group, keys: c.keys, icon: c.icon, run: c.run }]));
    }
    if (want("Life") && one) {
      const list = q ? best(ALIVE.filter((a) => (!a.icons || one.look.icon) && (!a.writes || canWrite(one)) && (!a.parts || canStagger(editor.doc, one))), (a) => score(a.name, `${a.about} ${a.group} alive life move animate`)) : ALIVE.filter((a) => !a.icons && !a.writes && !a.parts).map((a) => [1, a] as const);
      out.push(...list.slice(0, kind === "All" ? (q ? 4 : 3) : 99).map(([s, a]): [number, Found] => [s + 0.2, { id: `life-${a.id}`, name: a.name, kind: "Life", hint: a.about, moves: a.id, run: () => { editor.change((d) => enliven(d, one.id, a)); editor.say(`${a.name}. Press Play to see it.`); } }]));
    }
    if (want("Layers") && (q || kind === "Layers")) {
      const nodes = [...(editor.doc.nodes ?? [])].reverse();
      out.push(...(q ? best(nodes, (n) => score(n.name ?? "", n.look.text)) : nodes.map((n) => [1, n] as const)).slice(0, kind === "All" ? 4 : 99).map(([s, n]): [number, Found] => [s, { id: n.id, name: n.name ?? n.id, kind: "Layers", hint: n.look.text && n.look.text !== n.name ? n.look.text : "Select it", node: n, run: () => { editor.inside = holderOf(editor.doc, n)?.id ?? ""; editor.select([n.id]); } }]));
    }
    if (want("Icons") && library && (q || kind === "Icons")) {
      const names = library.names.filter((n) => words.every((w) => n.includes(w))).sort((a, b) => +b.startsWith(words[0] ?? "") - +a.startsWith(words[0] ?? "") || a.length - b.length);
      out.push(...names.slice(0, kind === "All" ? 5 : 60).map((n): [number, Found] => [n === words.join("-") ? 5 : 0.9, { id: `icon-${n}`, name: n, kind: "Icons", hint: "Add this icon", teqon: n, run: () => editor.addIcon(n, { style: "line", weight: "regular", corners: "round", tile: false, ...DEFAULT_COLOURS }).catch(() => editor.say("That icon couldn't be added. Check your connection.")) }]));
    }
    if (want("Templates") && (q || kind === "Templates")) {
      const list = q ? best(TEMPLATES, (t) => score(t.name, `${t.category} ${t.words.title} template`)) : TEMPLATES.map((t) => [1, t] as const);
      out.push(...list.slice(0, kind === "All" ? 4 : 120).map(([s, t]): [number, Found] => [s - 0.3, { id: `t-${t.id}`, name: t.name, kind: "Templates", hint: SIZES[t.size][0], icon: "layout", run: async () => { try { load(await build(t)); } catch { editor.say("That template couldn't be made. Check your connection."); } } }]));
    }
    // Kinds stay together, the one with the best match first.
    const top = new Map<Kind, number>();
    for (const [s, f] of out) top.set(f.kind, Math.max(top.get(f.kind) ?? 0, s));
    return out.sort((a, b) => top.get(b[1].kind)! - top.get(a[1].kind)! || KINDS.indexOf(a[1].kind) - KINDS.indexOf(b[1].kind) || b[0] - a[0]).map(([, f]) => f);
  });
  $effect(() => { void query; void kind; at = 0; });

  function go(f?: Found) {
    if (!f) return;
    editor.finding = false;
    if (f.kind === "Actions" && f.id !== "colour") try { localStorage.setItem(KEY, JSON.stringify([f.id, ...recent.filter((r) => r !== f.id)].slice(0, 4))); } catch { /* not kept */ }
    f.run();
  }
  function onkeydown(e: KeyboardEvent) {
    e.stopPropagation();
    if (e.key === "Escape" || ((e.metaKey || e.ctrlKey) && e.key === "k")) { e.preventDefault(); editor.finding = false; }
    else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      at = (at + (e.key === "ArrowDown" ? 1 : -1) + found.length) % (found.length || 1);
      requestAnimationFrame(() => box.querySelector(`#found-${at}`)?.scrollIntoView({ block: "nearest" }));
    } else if (e.key === "Enter" && e.target === field) { e.preventDefault(); go(found[at]); }
  }
</script>

<!-- svelte-ignore a11y_no_static_element_interactions, a11y_click_events_have_key_events -->
<div class="veil" onclick={(e) => { if (e.target === e.currentTarget) editor.finding = false; }} {onkeydown}>
  <div class="box" role="dialog" aria-modal="true" aria-label="Find anything" bind:this={box}>
    <label class="ask"><Icon name="search" /><input bind:this={field} bind:value={query} role="combobox" aria-expanded="true" aria-controls="found" aria-activedescendant="found-{at}" aria-label="Find anything" placeholder={editor.one ? "What should happen to it? Try “shy” or “#FF7A5C”" : "Find an action, icon, layer or template"} spellcheck="false" autocomplete="off" /><kbd>esc</kbd></label>
    <div class="kinds" role="group" aria-label="What to look for">{#each KINDS as k}{#if k !== "Life" || editor.one}<button class="btn" class:on={kind === k} aria-pressed={kind === k} onclick={() => { kind = k; field.focus(); }}>{k}</button>{/if}{/each}</div>
    <ul id="found" role="listbox" aria-label="Found">
      {#each found as f, i (f.kind + f.id)}
        {#if !i || found[i - 1].kind !== f.kind}<li class="kind" role="presentation">{!words.length && f.kind === "Actions" && kind === "All" ? "Often used" : f.kind === "Life" && editor.one ? `Life for ${editor.one.name}` : f.kind}</li>{/if}
        <li id="found-{i}" role="option" aria-selected={at === i} class:at={at === i} onpointermove={() => (at = i)} onclick={() => go(f)}>
          <span class="pic">{#if f.moves}<Moves id={f.moves} />{:else if f.node}<Thumb doc={editor.doc} node={f.node} />{:else if f.teqon && library}<span class="tile">{@html library.renderTeqon(library.icons[f.teqon], { style: "line", weight: "regular", corners: "round", primary: seen(DEFAULT_COLOURS.fill), secondary: seen(DEFAULT_COLOURS.stroke), size: 20 })}</span>{:else if f.colour}<span class="tile" style:background={f.colour}></span>{:else if f.icon}<Icon name={f.icon} two />{/if}</span>
          <b>{f.name}</b><span class="note">{f.hint ?? ""}</span>{#if f.keys}<kbd>{keyText(f.keys)}</kbd>{/if}
        </li>
      {:else}<li class="none">Nothing is called that. Try a simpler word.</li>{/each}
    </ul>
  </div>
</div>

<style>
  .veil { position: fixed; inset: 0; z-index: 50; background: var(--scrim); display: grid; justify-items: center; align-items: start; padding: min(14vh, 8.125rem) 0.875rem 0.875rem; }
  .box { width: min(38.75rem, 100%); max-height: min(35rem, 74vh); display: flex; flex-direction: column; background: var(--dialog); border-radius: 1.625rem; box-shadow: 0 0 0 1px var(--line), var(--shadow); overflow: hidden; animation: in 0.18s cubic-bezier(0.2, 1.3, 0.4, 1); }
  @keyframes in { from { opacity: 0; transform: translateY(-0.625rem) scale(0.98); } }
  .ask { display: flex; align-items: center; gap: 0.75rem; padding: 1rem 1.25rem 0.625rem; }
  .ask > :global(svg) { width: 1.375rem; height: 1.375rem; color: var(--accent); flex: none; }
  .ask input { flex: 1; min-width: 0; border: 0; background: none; font-size: 1.125rem; color: var(--bright); outline: none; padding: 0.25rem 0; }
  .kinds { display: flex; gap: 0.3125rem; padding: 0 1rem 0.75rem; border-bottom: 1px solid var(--line); overflow-x: auto; scrollbar-width: none; }
  .kinds .btn { min-height: 1.75rem; padding: 0.1875rem 0.75rem; font-size: 0.8125rem; }
  ul { list-style: none; margin: 0; padding: 0.25rem 0.5rem 0.625rem; overflow: auto; }
  .kind { font-size: 0.75rem; font-weight: 600; color: var(--muted); padding: 0.625rem 0.75rem 0.25rem; }
  li[role="option"] { display: flex; align-items: center; gap: 0.75rem; padding: 0.3125rem 0.75rem; min-height: 2.625rem; border-radius: 0.8125rem; cursor: pointer; }
  li.at { background: var(--soft); }
  li b { font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; flex: 0 1 auto; }
  li .note { flex: 1; color: var(--muted); font-size: 0.8125rem; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .pic { width: 1.875rem; height: 1.875rem; flex: none; display: grid; place-items: center; color: var(--steel); }
  .pic > :global(svg:not(.art)) { width: 1.1875rem; height: 1.1875rem; }
  .pic > :global(*) { max-width: 1.875rem; max-height: 1.875rem; }
  .at .pic { color: var(--accent); }
  .tile { width: 1.75rem; height: 1.75rem; border-radius: 0.5625rem; background: var(--tile); display: grid; place-items: center; }
  .none { padding: 1.375rem 0.75rem; color: var(--muted); }
</style>
