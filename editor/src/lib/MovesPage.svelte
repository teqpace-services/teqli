<script lang="ts">
  import { type Alive, ALIVE, canStagger, canWrite, giveLife, LEAVES } from "./alive";
  import { settle } from "./compose";
  import { editor } from "./editor.svelte";
  import type { Kind } from "./element-kit";
  import { sample } from "./element-samples";
  import { kindOf } from "./elements";
  import { blankDoc, clone, type Doc, find, readableOn } from "./model";
  import type { Sheet } from "./style";
  import { iconNow } from "./teqons";

  /** Ways to arrive, to leave and to answer, each on a small card that does it when pressed. */
  const { sheet, mine, dark, add }: { sheet: Sheet; mine: Sheet; dark: boolean; add: (k: Kind) => void } = $props();
  const ICONS = ["heart", "bell", "mail", "calendar", "sticker"], COLOURS = ["primary-500", "accent", "success-500", "accent-500", "info-500"];
  const val = (id: string) => String(sheet.tokens.find((t) => t.id === id)?.value ?? "#2457F5");
  const arriving = ALIVE.filter((a) => a.group === "Comes in"), shake = ALIVE.find((a) => a.id === "not-that")!;
  function card(p: Alive, i: number): Doc {
    if (p.writes) {
      const d = blankDoc(220, 150, "component");
      delete d.board.background;
      d.nodes = [{ id: "it", type: "text", look: { x: 110, y: 75, width: 190, height: 70, text: p.writes === "words" ? "Plants that forgive a missed week" : "Hello, Ada", wrap: true, align: "center", fontSize: p.writes === "words" ? 21 : 26, fontWeight: 700, lineHeight: 1.2, textColor: dark ? "#F6F2FA" : "#1C1524" } }];
      settle(d);
      giveLife(d, "it", p);
      return d;
    }
    if (p.parts) {
      const d = blankDoc(220, 150, "component");
      delete d.board.background;
      d.nodes = [{ id: "it", type: "group", look: { x: 110, y: 75, width: 170, height: 114 } }, ...[0, 1, 2].map((r) => ({ id: `row${r}`, type: "rect" as const, rig: { parent: "it" }, look: { x: 110, y: 35 + r * 40, width: 170, height: 32, cornerRadius: 10, fill: val(COLOURS[r]) } }))];
      giveLife(d, "it", p);
      return d;
    }
    i %= ICONS.length;
    const d = blankDoc(220, 150, "component"), icon = iconNow(ICONS[i], { style: "line", weight: "regular", corners: "round" });
    delete d.board.background;
    d.nodes = [{ id: "it", type: "rect", look: { x: 110, y: 75, width: 96, height: 66, cornerRadius: 18, fill: val(COLOURS[i]) } }, ...(icon ? [{ id: "sign", type: "teqon" as const, rig: { parent: "it" }, look: { x: 110, y: 75, width: 30, height: 30, fill: readableOn(val(COLOURS[i])), stroke: readableOn(val(COLOURS[i])), icon } }] : [])];
    giveLife(d, "it", p);
    for (const t of d.timelines ?? []) if (p.group === "Comes in") t.autoplay = true;
    return d;
  }
  const wrong = $derived.by(() => {
    const d = blankDoc(220, 150, "component");
    delete d.board.background;
    d.nodes = [{ id: "it", type: "group", look: { x: 110, y: 75, width: 156, height: 50 } }, ...["4", "2", "0", "7"].map((text, i) => ({ id: `n${i}`, type: "rect" as const, rig: { parent: "it" }, look: { x: 50 + i * 40, y: 75, width: 34, height: 48, cornerRadius: 10, fill: "#1C1524", stroke: val("error-400"), strokeWidth: 2, text, textColor: "#FFFFFF", fontSize: 21, fontWeight: 700 } }))];
    giveLife(d, "it", shake);
    return d;
  });
  type Player = HTMLElement & { load(d: object): Promise<void>; setInput(id: string, v: boolean): void; play(id: string): unknown };
  const all = new Map<string, () => void>();
  function player(el: HTMLElement, { id, doc, again }: { id: string; doc: Doc; again: (p: Player) => unknown }) {
    const p = document.createElement("teqli-player") as Player;
    p.setAttribute("theme", dark ? "dark" : "light");
    el.append(p);
    let timer = 0;
    const start = () => p.load(clone(doc));
    let ready = start();
    all.set(id, () => { clearTimeout(timer); ready = ready.then(start); ready.then(() => { timer = window.setTimeout(() => again(p), 60); }); });
    return { destroy: () => { clearTimeout(timer); all.delete(id); p.remove(); } };
  }
  const go = (id: string) => all.get(id)?.();
  /** It goes, and a moment later it is back. */
  const leaves = (id: string) => (p: Player) => { p.setInput("it.shown", false); setTimeout(() => p.isConnected && p.setInput("it.shown", true), 1500); void id; };
  function everything() { [...all.keys()].forEach((id, i) => setTimeout(() => go(id), i * 220)); }
  const picked = $derived(editor.one && !editor.one.part ? editor.one : null);
  function use(p: Alive) { const id = picked!.id; editor.change((d) => { if (find(d, id)) giveLife(d, id, p); }); editor.library = null; editor.say(`${p.name} it is. Press Play to see it live.`); }
  const ANSWERS = ["done", "hooray", "sorry"].map((id) => kindOf(id)!);
</script>

{#snippet one(id: string, name: string, about: string, doc: Doc, again: (p: Player) => unknown, p?: Alive, k?: Kind)}
  <div class="one"><button class="play" aria-label="{name}: see it" onclick={() => go(id)}><span class="show" style:background={k ? val("paper") : undefined} use:player={{ id, doc, again }}></span><b>{name}</b><small>{about}</small></button>
    {#if p && picked && (!p.writes || canWrite(picked)) && (!p.parts || canStagger(editor.doc, picked))}<button class="use" onclick={() => use(p)}>Use it</button>{:else if k}<button class="use" onclick={() => add(k)}>Add it</button>{/if}</div>
{/snippet}

<div class="moves">
  <div class="title"><div><h1>How things come, go and answer</h1><p>Press any of them to see it move.{picked ? ` “Use it” gives it to ${picked.name ?? "what you picked"}.` : " Pick something in your design first, and you can give it one."}</p></div><button class="btn main big" onclick={everything}>Play them all</button></div>
  <h3>Arriving</h3><div class="row">{#each arriving as p, i (p.id)}{@render one(p.id, p.name, p.about, card(p, i), () => {}, p)}{/each}</div>
  <h3>Leaving</h3><div class="row">{#each LEAVES as p, i (p.id)}{@render one(p.id, p.name, p.about, card(p, i), leaves(p.id), picked?.element ? undefined : p)}{/each}</div>
  <h3>Answering</h3>{#key dark}<div class="row">{#each ANSWERS as k (k.id)}{@render one(k.id, k.name, k.about, sample(k, mine, { look: sheet.style.look, pad: 24, props: { title: "", text: "", shows: "now" } }), () => {}, undefined, k)}{/each}{@render one("wrong", "Not that one", "Shakes its head", wrong, (p) => p.setInput("wrong", true), shake)}</div>{/key}
</div>

<style>
  .moves { grid-column: 2 / -1; overflow: auto; display: flex; flex-direction: column; gap: 0.6875rem; padding: 0.1875rem 0.1875rem 1.25rem; margin: -0.1875rem; scrollbar-width: none; } .moves > * { flex: none; } h1 { font-size: 1.6875rem; margin: 0; letter-spacing: -0.02em; } h3 { font-size: 1rem; margin: 0.375rem 0 0; } .title { display: flex; justify-content: space-between; align-items: center; gap: 0.875rem; } .title p { margin: 2px 0 0; color: var(--muted); } .big { min-height: 2.875rem; padding: 0 1.375rem; flex: none; }
  .row { display: grid; grid-template-columns: repeat(auto-fit, minmax(10.625rem, 1fr)); gap: 0.75rem; } .one { position: relative; border-radius: 1.25rem; background: var(--soft); min-width: 0; } .play { width: 100%; border: 0; background: none; padding: 0.625rem 0.875rem 0.9375rem; display: grid; justify-items: center; gap: 1px; border-radius: 1.25rem; } .play:hover { box-shadow: inset 0 0 0 2px var(--softer); } .show { height: 8.25rem; width: 100%; border-radius: 0.8125rem; margin-bottom: 0.5rem; display: grid; place-items: center; overflow: hidden; pointer-events: none; } .show :global(teqli-player) { display: block; width: 100%; max-width: 12.5rem; max-height: 8.25rem; } small { color: var(--muted); font-size: 0.8125rem; }
  .use { position: absolute; right: 0.5rem; top: 0.5rem; border: 0; border-radius: 62.4375rem; background: var(--dialog); color: var(--bright); min-height: 1.875rem; padding: 0 0.75rem; font-size: 0.8125rem; font-weight: 600; opacity: 0; } .one:hover .use, .use:focus-visible { opacity: 1; }
  @media (max-width: 860px) { .title { display: grid; } .row { grid-template-columns: 1fr 1fr; } .use { opacity: 1; min-height: 2.5rem; } .show { height: 6.25rem; } }
</style>
