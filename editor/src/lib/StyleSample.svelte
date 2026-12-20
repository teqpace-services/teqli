<script lang="ts" module>
  import type { Letters, Shadow, Token } from "./model";
  const letters = (v: Letters) => `${v.fontWeight} ${v.fontSize}px/${v.lineHeight} ${v.font ? `"${v.font}", ` : ""}system-ui, sans-serif`;
  /** Every name as a CSS value, light or dark. */
  export function asVars(tokens: Token[], dark: boolean): string {
    return tokens.map((t) => {
      const v = dark ? t.dark ?? t.value : t.value;
      return `--s-${t.id}:${t.type === "number" ? `${v}px` : t.type === "words" ? letters(v as Letters) : t.type === "shadow" ? (({ x, y, blur, color }) => `${x}px ${y}px ${blur}px ${color}`)(v as Shadow) : v}`;
    }).join(";");
  }
</script>

<script lang="ts">
  import { onMount } from "svelte";
  import type { Style } from "./model";
  import { editor } from "./editor.svelte";
  import { loadTeqons } from "./teqons";
  import { readableOn } from "./model";
  import { inkOf } from "./style";

  /** A small screen made only from the style's names. `brief` is a card's worth. */
  const { style, tokens, dark = false, brief = false }: { style: Style; tokens: Token[]; dark?: boolean; brief?: boolean } = $props();
  const vars = $derived(asVars(tokens, dark)), val = (id: string) => { const t = tokens.find((x) => x.id === id); return String((dark ? t?.dark : undefined) ?? t?.value ?? "#000000"); };
  let lib = $state.raw<Awaited<ReturnType<typeof loadTeqons>> | null>(null);
  onMount(() => { loadTeqons().then((l) => (lib = l), () => {}); });
  const icon = (name: string, size = 22, one = "link", two = "accent") => lib?.renderTeqon(lib.icons[name], { ...style.icons, primary: val(one), secondary: val(two), size, id: `sample-${name}-${size}-${dark}` }) ?? "";
  const logo = $derived(dark && style.logoDark ? style.logoDark : style.logos?.[0]), called = $derived(!editor.doc.name || editor.doc.name === "Untitled" ? "Nook" : editor.doc.name), letter = $derived((called.match(/\p{L}/u)?.[0] ?? "N").toUpperCase());
</script>

<div class="sample {style.look}" class:brief style={vars} style:background="var(--s-paper)" lang="en">
  {#snippet mark()}{#if logo}<img class="logo" src="data:{logo.type};base64,{logo.data}" alt="" />{:else}<span class="mark" style:background={style.primary} style:color={readableOn(style.primary)}>{letter}</span>{/if}{/snippet}
  <header class={style.header}>{#if style.header === "center"}<span class="side">{@html icon("menu", 20, "ink", "ink")}</span>{@render mark()}<span class="side">{@html icon("user", 20, "ink", "accent")}</span>{:else}{@render mark()}<b>{called}</b>{#if !brief}<em>Menu</em><em>Visit</em>{/if}<span class="side end">{@html icon("menu", 20, "ink", "ink")}</span>{/if}</header>
  {#if brief}
    <h4>Friday dinner</h4><p class="small">7 pm, four seats left.</p>
    <div class="row"><u class="button">Reserve</u>{@html icon("calendar", 24)}</div>
    <div class="dots"><i style:background={style.primary}></i><i style:background={style.secondary}></i><i style:background="var(--s-soft)"></i><i style:background={inkOf(style)}></i></div>
  {:else}
    <h1 class:wide={style.header === "big"}>A table by the window, just for you</h1>
    <p>Dinner is slow here on purpose. Tell us when, and we will light the candle.</p>
    <div class="entry"><i>Your name</i><span>Ada Obi</span></div>
    <div class="row"><u class="button">Reserve</u><u class="button second">See the menu</u></div>
    <div class="cards">
      <div class="card">{@html icon("calendar")}<b>Friday dinner</b><small>7 pm, four seats left</small><span class="bar"><i></i></span></div>
      <div class="card">{@html icon("bell")}<b>Remind me</b><small>An hour before</small><span class="row between"><span class="new">New</span><span class="switch"><i></i></span></span></div>
    </div>
    <div class="good">{@html icon("check-circle", 20, "good-text", "good-text")}Booked. See you on Friday.</div>
    <nav>{#each [["home", "Home"], ["calendar", "Visits"], ["heart", "Saved"], ["user", "You"]] as [name, words], i}<span class:on={!i}>{@html icon(name, 22, i ? "quiet" : "link", i ? "quiet" : "accent")}{words}</span>{/each}</nav>
  {/if}
</div>

<style>
  .sample { color: var(--s-text); font: var(--s-words-body); padding: 22px 24px 0; border-radius: 20px; display: flex; flex-direction: column; gap: 14px; min-height: 100%; text-align: left; transition: background 0.2s; }
  .sample > * { flex: none; margin: 0; } b { color: var(--s-ink); } u { text-decoration: none; } em { font-style: normal; font: var(--s-words-body-small); color: var(--s-text); }
  header { display: flex; align-items: center; gap: 10px; } header b { font: var(--s-words-h5); flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } header.center { justify-content: space-between; } header.big { padding-bottom: 8px; border-bottom: 1px solid var(--s-edge); }
  .side { width: 22px; display: grid; } .end { margin-left: 6px; } .mark { width: 34px; height: 34px; border-radius: min(var(--s-corner-2), 11px); display: grid; place-items: center; font: 700 17px var(--head); } .logo { height: 34px; max-width: 130px; object-fit: contain; }
  h1 { font: var(--s-words-h2); letter-spacing: -0.02em; color: var(--s-ink); text-wrap: balance; } h1.wide { font: var(--s-words-h1); letter-spacing: -0.02em; } h4 { font: var(--s-words-h4); color: var(--s-ink); letter-spacing: -0.01em; } p { color: var(--s-quiet); } .small, small { font: var(--s-words-body-small); color: var(--s-quiet); }
  .entry { display: grid; gap: 6px; } .entry i { font-style: normal; font: var(--s-words-label); color: var(--s-ink); } .entry span { background: var(--s-field-fill); box-shadow: inset 0 0 0 1.5px var(--s-field-edge); border-radius: var(--s-field-corners); padding: 11px 14px; color: var(--s-ink); } .soft .entry span { box-shadow: inset 0 0 0 1px var(--s-field-edge), inset 0 2px 5px rgb(0 0 0 / 0.05); } .playful .entry span { box-shadow: inset 0 0 0 2px var(--s-ink); }
  .row { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; } .button { font: var(--s-words-button); background: var(--s-button-fill); color: var(--s-button-text); border-radius: min(var(--s-button-corners), 26px); padding: 12px 20px; } .brief .button { padding: 10px 16px; font-size: 14px; } .soft .button:not(.second) { box-shadow: var(--s-shadow-middle); } .playful .button { box-shadow: 0 0 0 2px var(--s-ink), 4px 5px 0 1px var(--s-accent); rotate: -1.5deg; }
  .second { background: none; color: var(--s-button2-text); box-shadow: inset 0 0 0 1.5px var(--s-button2-edge); } .playful .second { rotate: 1deg; background: var(--s-card); }
  .cards { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; } .card { display: grid; gap: 5px; align-content: start; background: var(--s-card-fill); border-radius: var(--s-card-corners); padding: 15px; box-shadow: inset 0 0 0 1px var(--s-card-edge); } .card b { font: var(--s-words-h6); } .soft .card { box-shadow: inset 0 0 0 1px var(--s-card-edge), var(--s-shadow-low); } .playful .card { box-shadow: 0 0 0 2px var(--s-ink), 4px 5px 0 1px var(--s-accent); }
  .bar { height: 6px; border-radius: 3px; background: var(--s-bar-track); margin-top: 8px; overflow: hidden; } .bar i { display: block; width: 68%; height: 100%; border-radius: 3px; background: var(--s-bar-fill); } .between { justify-content: space-between; margin-top: 2px; }
  .new { background: var(--s-accent); color: var(--s-onAccent); font: var(--s-words-caption); font-weight: 600; padding: 2px 9px; border-radius: 99px; } .switch { width: 36px; height: 22px; border-radius: 11px; background: var(--s-on-fill); position: relative; } .switch i { position: absolute; right: 3px; top: 3px; width: 16px; height: 16px; border-radius: 50%; background: var(--s-onMain); }
  .good { display: flex; align-items: center; gap: 9px; background: var(--s-good); color: var(--s-good-text); border-radius: var(--s-corner-2); padding: 11px 14px; font: var(--s-words-label); }
  nav { display: flex; justify-content: space-around; margin: auto -24px 0 !important; padding: 10px 8px 13px; border-top: 1px solid var(--s-edge); } nav span { display: grid; justify-items: center; gap: 3px; font: 500 12px/1.2 "Public Sans", sans-serif; color: var(--s-quiet); } nav .on { color: var(--s-link); font-weight: 700; }
  .brief { padding: 18px; gap: 9px; border-radius: 0; min-height: 0; } .dots { display: flex; gap: 6px; padding-top: 4px; } .dots i { width: 26px; height: 11px; border-radius: 6px; box-shadow: inset 0 0 0 1px rgb(128 128 128 / 0.25); } .brief .mark { width: 28px; height: 28px; font-size: 14px; } .brief header b { display: none; } .brief header { justify-content: space-between; }
</style>
