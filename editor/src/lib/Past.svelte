<script lang="ts">
  import { type Change, compare } from "./compare";
  import { editor } from "./editor.svelte";
  import { history, type Past } from "./history.svelte";
  import Icon from "./Icon.svelte";
  import { boxOf, type Doc, find, isHidden, type TeqNode } from "./model";
  import { panels } from "./panels.svelte";
  import { split } from "./project";
  import { pictureOf } from "./still";

  /** An old version, to look at. Nothing here changes the design until someone says so. */
  const { past, left, right, foot }: { past: Past; left: number; right: number; foot: number } = $props();
  const ids = $derived(past.project.pages.flatMap((p) => p.screens));
  let chosen = $state(editor.at), hover = $state(""), picked = $state("");
  const at = $derived(past.project.parts[chosen] ? chosen : past.project.home);
  const part = $derived(past.project.parts[at]), board = $derived(part.board), src = $derived(pictureOf(past.project, at));
  $effect(() => { void past; void at; picked = ""; });
  const when = $derived(new Date(past.v.at).toLocaleString([], { weekday: panels.phone ? "short" : "long", hour: "numeric", minute: "2-digit", ...(Date.now() - past.v.at > 6 * 86_400_000 && { day: "numeric", month: "long" }) }));
  // Worked out once for each version looked at, since the design can't change meanwhile.
  const changes = $derived(compare(past.project, split(editor.file())));

  const doc = $derived({ ...past.project.shared, ...part } as Doc);
  /** The whole instance, not a piece of it. */
  const whole = (n: TeqNode): TeqNode => { let top = n; for (let p = find(doc, n.rig?.parent), i = 0; p && i < 50; p = find(doc, p.rig?.parent), i++) if (p.instance) top = p; return top; };
  function under(e: MouseEvent & { currentTarget: HTMLElement }): string {
    const r = e.currentTarget.getBoundingClientRect(), x = ((e.clientX - r.left) / r.width) * board.width, y = ((e.clientY - r.top) / r.height) * board.height;
    const n = part.nodes?.findLast((n) => { const b = boxOf(n); return n.type !== "group" && !isHidden(doc, n) && x >= b.x && y >= b.y && x <= b.x + b.width && y <= b.y + b.height; });
    return n ? whole(n).id : "";
  }
  const node = $derived(find(doc, picked)), box = $derived(find(doc, picked || hover));
  /** What became of it since: itself, or whatever it was taken out with. */
  const change = $derived.by<Change | undefined>(() => { for (let n = node, i = 0; n && i < 50; n = find(doc, n.rig?.parent), i++) { const c = changes.find((c) => c.id === `${at}/layer/${n!.id}` || (c.screen === at && c.what === "screen")); if (c) return c; } });
  const place = (n: TeqNode) => { const b = boxOf(n); return `left:${(b.x / board.width) * 100}%;top:${(b.y / board.height) * 100}%;width:${(b.width / board.width) * 100}%;height:${(b.height / board.height) * 100}%`; };
  const name = (n: TeqNode) => n.name || n.look.text || "Layer";
</script>

<svelte:window onkeydown={(e) => { if (e.key === "Escape" && !editor.menuAt) { if (picked) picked = ""; else history.past = null; } }} />

<section class="past" aria-label="An old version" style:padding="calc({panels.phone ? 78 : 92} / 16 * 1rem) calc({right}px + 1.375rem) calc({foot}px + {ids.length > 1 ? 70 : 18} / 16 * 1rem) calc({left}px + 1.375rem)">
  <div class="bar" style:left="calc({left}px + {panels.phone ? 0 : 0.875}rem)" style:right="calc({right}px + {panels.phone ? 0 : 0.875}rem)">
    {#if !panels.phone}<Icon name="history" />{/if}
    <p class:wrap={panels.phone}><b>{panels.phone ? "" : "Looking at "}{past.v.name ? `“${past.v.name}”` : when}</b><span>Your design now is safe.{panels.phone ? "" : " Nothing has changed."}</span></p>
    <button class="btn" onclick={() => history.compare(past.v.id)}>{#if !panels.phone}<Icon name="compare" />{/if}Compare</button>
    <button class="btn main" onclick={() => history.back(past.v, past.doc)}>{panels.phone ? "Bring back" : "Bring it back"}</button>
    <button class="tiny" aria-label="Stop looking" onclick={() => (history.past = null)}><Icon name="close" /></button>
  </div>
  <div class="fit">
    <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
    <div class="sheet" style:aspect-ratio="{board.width} / {board.height}" style:--r={board.width / board.height} style:--w="{board.width * 1.5}px" onpointermove={(e) => (hover = under(e))} onpointerleave={() => (hover = "")} onclick={(e) => { if (!(e.target as Element).closest(".at")) picked = under(e); }}>
      <img {src} alt="{board.name || 'The design'}, as it was" draggable="false" />
      {#if box}<i class="box" class:picked={!!picked} style={place(box)}></i>{/if}
      {#if node && !panels.phone}{@const b = boxOf(node)}{@const low = b.y + b.height < board.height * 0.7}<div class="at" style:top={low ? `calc(${((b.y + b.height) / board.height) * 100}% + 10px)` : undefined} style:bottom={low ? undefined : `calc(${(1 - b.y / board.height) * 100}% + 10px)`}>{@render what(node)}</div>{/if}
    </div>
  </div>
  {#if node && panels.phone}<div class="at phone" style:bottom="calc({foot}px + 0.625rem)">{@render what(node)}</div>
  {:else if ids.length > 1}<div class="pick" style:left="calc(50% + {(left - right) / 2}px)" style:bottom="calc({foot}px + 0.75rem)"><label class="field"><span>Screen</span><select aria-label="Screen" value={at} onchange={(e) => (chosen = e.currentTarget.value)}>{#each ids as id (id)}<option value={id}>{past.project.parts[id].board.name || "Screen 1"}</option>{/each}</select></label></div>{/if}
</section>

{#snippet what(n: TeqNode)}
  <div class="was" role="group" aria-label="{name(n)}, as it was">
    <small>{name(n)}, as it was</small>
    {#if change}<button onclick={() => { history.one(past.project, change!); history.past = null; }}><Icon name="undo" />Bring back only this</button>{:else}<em>It's the same now.</em>{/if}
    <button onclick={() => history.follow(at, n.id, name(n))}><Icon name="history" />How it has changed</button>
  </div>
{/snippet}

<style>
  .past { position: absolute; inset: 0; z-index: 2; background: var(--stage); animation: in 0.16s ease-out; }
  @keyframes in { from { opacity: 0; } }
  .bar { position: absolute; top: 0.875rem; min-height: 3.625rem; display: flex; align-items: center; gap: 0.5rem; padding: 0.5rem 0.5rem 0.5rem 1.125rem; border-radius: 1.25rem; background: color-mix(in srgb, var(--part) 20%, var(--dialog)); box-shadow: 0 0 0 1px color-mix(in srgb, var(--part) 45%, transparent), var(--shadow); z-index: 2; }
  .bar > :global(svg) { width: 1.3125rem; height: 1.3125rem; color: var(--part); flex: none; margin-right: 0.375rem; }
  .bar p { flex: 1; margin: 0; min-width: 0; line-height: 1.3; } .bar b { display: block; font-size: 0.9375rem; } .bar b, .bar span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .bar span { display: block; font-size: 0.8125rem; }
  .bar .btn { display: inline-flex; align-items: center; gap: 0.4375rem; min-height: 2.5rem; flex: none; } .bar .btn :global(svg) { width: 1.125rem; height: 1.125rem; } .bar .tiny { width: 2.375rem; height: 2.375rem; }
  .fit { width: 100%; height: 100%; display: grid; place-items: center; container-type: size; }
  .sheet { position: relative; width: min(100cqw, calc(100cqh * var(--r)), var(--w)); box-shadow: 0 0 0 0.1875rem var(--part), var(--shadow); border-radius: 0.25rem; cursor: default; }
  img { display: block; width: 100%; height: 100%; user-select: none; }
  .box { position: absolute; box-shadow: 0 0 0 1.5px var(--mark); border-radius: 2px; pointer-events: none; opacity: 0.6; } .box.picked { opacity: 1; box-shadow: 0 0 0 2px var(--mark); }
  .at { position: absolute; left: 50%; transform: translateX(-50%); z-index: 3; } .was { width: 14.5rem; padding: 0.5rem; border-radius: 1.125rem; background: var(--dialog); box-shadow: 0 0 0 1px var(--line), var(--shadow); animation: in 0.14s ease-out; }
  .was small { display: block; padding: 0.25rem 0.625rem 0.375rem; color: var(--muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .was em { display: block; font-style: normal; padding: 0.25rem 0.625rem 0.5rem; }
  .was button { display: flex; align-items: center; gap: 0.625rem; width: 100%; min-height: 2.5rem; border: 0; background: none; border-radius: 0.75rem; padding: 0 0.625rem; font-weight: 600; color: var(--bright); text-align: left; } .was button:hover { background: var(--soft); } .was :global(svg) { width: 1.125rem; height: 1.125rem; color: var(--steel); }
  .pick { position: absolute; transform: translateX(-50%); width: 15rem; padding: 0; margin: 0; background: none; } .pick .field { width: 100%; min-height: 2.625rem; background: var(--dialog); box-shadow: 0 0 0 1px var(--line), var(--shadow); border-radius: 0.875rem; }
  @media (max-width: 860px) { .bar .wrap b { white-space: normal; font-size: 0.875rem; line-height: 1.2; } .bar .wrap span { font-size: 0.75rem; } .bar { top: 0.5rem; padding: 0.5rem 0.5rem 0.5rem 0.875rem; gap: 0.375rem; } .bar .btn { min-height: 2.75rem; padding: 0 0.8125rem; } .bar .tiny { width: 2.75rem; height: 2.75rem; } .was button, .pick .field { min-height: 2.75rem; } }
</style>
