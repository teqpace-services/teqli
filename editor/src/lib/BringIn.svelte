<script lang="ts">
  import { bring, mend, type Offer, offers } from "./compare";
  import { settle } from "./compose";
  import Dialog from "./Dialog.svelte";
  import { editor } from "./editor.svelte";
  import { history } from "./history.svelte";
  import Icon from "./Icon.svelte";
  import { boxOf, clone, type Doc, find, union } from "./model";
  import { join, partOf, type Project, sharedOf, split } from "./project";
  import { pictureOf } from "./still";

  /** What a copy has to offer its project. What doesn't clash joins by itself; the rest is a choice between two pictures. */
  const { copy, close }: { copy: string; close: () => void } = $props();
  type Both = Awaited<ReturnType<typeof history.both>>;
  let got = $state.raw<(Both & { b: Project; m: Project; t: Project; all: Offer[] }) | null>(null), problem = $state(""), busy = $state(false);
  let off = $state<Record<string, boolean>>({}), take = $state<Record<string, boolean>>({});
  // svelte-ignore state_referenced_locally
  history.both(copy).then((x) => { const b = split(x.base), m = split(x.mine), t = split(x.theirs); got = { ...x, b, m, t, all: offers(b, m, t) }; }, (e) => { problem = e instanceof Error ? e.message : String(e); });

  const easy = $derived(got?.all.filter((o) => !o.clash) ?? []), hard = $derived(got?.all.filter((o) => o.clash) ?? []);
  const chosen = $derived([...easy.filter((o) => !off[o.change.id]), ...hard.filter((o) => take[o.change.id])]);
  const name = $derived(got?.theirs.name ?? "the copy");
  /** The project with these changes in it. Screens first, so what links to them finds them. */
  function mix(list: Offer[]): Project {
    const p = clone(got!.m);
    for (const o of list.toSorted((a, b) => Number(b.change.what === "screen") - Number(a.change.what === "screen"))) bring(p, got!.t, o.change);
    mend(p);
    for (const [id, part] of Object.entries(p.parts)) { const d = { ...clone(p.shared), ...part } as Doc; settle(d); p.parts[id] = partOf(d); if (id === p.home) p.shared = sharedOf(d); }
    return p;
  }
  const done = $derived(got ? mix(chosen) : null);
  let seen = $state("");
  const screen = $derived(done ? (done.parts[seen] ? seen : (chosen.find((o) => o.change.screen && done!.parts[o.change.screen])?.change.screen ?? done.home)) : "");
  const ids = $derived(done?.pages.flatMap((p) => p.screens) ?? []);
  const nameOf = (id: string) => (done?.parts[id] ?? got?.t.parts[id])?.board.name || "Screen 1";
  const about = (o: Offer) => { const c = o.change; return c.what === "screen" ? (c.kind === "added" ? "A new screen" : "Taken out in the copy") : c.kind === "added" ? "New" : c.kind === "removed" ? "Taken out in the copy" : c.now || c.short; };
  const title = (o: Offer) => (o.change.what === "screen" ? `${o.change.kind === "removed" ? "Without the" : "New"} screen: ${o.change.name}` : o.change.name);
  /** The part of the screen where it is, on either side. */
  function crop(o: Offer, p: Project) {
    const id = o.change.screen, part = id && p.parts[id];
    if (!part) return "";
    const boxes = [got!.m, got!.t].map((x) => find(x.parts[id]! as Doc, o.change.thing)).filter((n) => !!n).map(boxOf), b = o.change.what === "layer" ? union(boxes) : null, { width, height } = part.board;
    const w = b ? Math.min(width, Math.max(b.width * 1.5, width * 0.5)) : width, h = w * 0.66;
    const x = b ? Math.max(0, Math.min(width - w, b.x + b.width / 2 - w / 2)) : 0, y = b ? Math.max(0, Math.min(Math.max(0, height - h), b.y + b.height / 2 - h / 2)) : 0;
    return pictureOf(p, id, { x, y, width: w, height: h });
  }
  async function go() {
    if (!got || !done) return;
    busy = true;
    try { await history.bringIn(copy, got.from, got.theirs, join(done), chosen.length); close(); } catch (e) { problem = e instanceof Error ? e.message : String(e); busy = false; }
  }
  const words = (n: number) => (n === 1 ? "1 change" : `${n} changes`);
</script>

<Dialog title={got ? `Bring in “${name}”` : "Bring it in"} width={1080} {close}>
  {#if problem}<p>{problem}</p>
  {:else if !got}<p class="hint">Looking at what changed…</p>
  {:else if !got.all.length}<p>There is nothing new in “{name}”. Everything in it is in {got.from.name} already.</p>
  {:else}
    <p class="lead">Choose what {got.from.name} gets.</p>
    <div class="two">
      <div class="list">
        {#if easy.length}
          <header><h3>These fit straight in</h3><button class="tiny words" onclick={() => { const any = easy.some((o) => !off[o.change.id]); off = Object.fromEntries(easy.map((o) => [o.change.id, any])); }}>{easy.some((o) => !off[o.change.id]) ? "Untick all" : "Tick all"}</button></header>
          {#each easy as o (o.change.id)}<label class="one"><input type="checkbox" checked={!off[o.change.id]} onchange={(e) => { off[o.change.id] = !e.currentTarget.checked; if (o.change.screen) seen = o.change.screen; }} /><span><b>{title(o)}</b><small>{about(o)}{#if ids.length > 1 && o.change.screen && o.change.what !== "screen"}. On {nameOf(o.change.screen)}{/if}</small></span></label>{/each}
        {/if}
        {#if hard.length}
          <header><h3>You changed {hard.length === 1 ? "this" : "these"} in both. Which one?</h3></header>
          {#each hard as o (o.change.id)}
            {@const mine = crop(o, got.m)}{@const theirs = crop(o, got.t)}
            <p class="which" id="which-{o.change.id}">{title(o)}{#if ids.length > 1 && o.change.screen && o.change.what !== "screen"}, on {nameOf(o.change.screen)}{/if}</p>
            <div class="pair" role="radiogroup" aria-labelledby="which-{o.change.id}">
              {#each [[false, "Keep yours", o.mine?.kind === "removed" ? "You took it out" : o.mine?.now || "As it is now", mine], [true, "Take the new one", about(o), theirs]] as const as [on, label, what, src]}
                <button role="radio" aria-checked={!!take[o.change.id] === on} onclick={() => { take[o.change.id] = on; if (o.change.screen) seen = o.change.screen; }}><span class="pic" style:background={(o.change.screen && (on ? got.t : got.m).parts[o.change.screen]?.board.background) || undefined}>{#if src}<img {src} alt="" />{/if}</span><span><b>{label}</b><small>{what}</small></span></button>
              {/each}
            </div>
          {/each}
        {/if}
      </div>
      <aside>
        <h3>How it will look</h3>
        {#if done && screen}<img src={pictureOf(done, screen)} alt="{nameOf(screen)} with these changes" />{/if}
        {#if ids.length > 1}<label class="field"><span>Screen</span><select aria-label="Screen to see" value={screen} onchange={(e) => (seen = e.currentTarget.value)}>{#each ids as id (id)}<option value={id}>{nameOf(id)}</option>{/each}</select></label>{/if}
      </aside>
    </div>
    <footer><p class="hint">A version is kept first, so you can undo all of this.</p><button class="btn" onclick={close}>Not now</button><button class="btn main" disabled={!chosen.length || busy} onclick={go}><Icon name="merge" />{chosen.length ? `Bring in ${words(chosen.length)}` : "Choose something"}</button></footer>
  {/if}
</Dialog>

<style>
  .lead { margin: -0.875rem 0 1.125rem; color: var(--muted); }
  .two { display: grid; grid-template-columns: minmax(0, 1fr) 18.75rem; gap: 1.5rem; align-items: start; } .list { max-height: min(56vh, 38.75rem); overflow: auto; margin: 0 -0.375rem; padding: 0 0.375rem 0.25rem; }
  header { display: flex; align-items: center; justify-content: space-between; min-height: 2.125rem; } header:not(:first-child) { margin-top: 1.125rem; } h3 { font-size: 1rem; margin: 0 0 0.25rem; } .words { width: auto; padding: 0 0.625rem; font-weight: 600; color: var(--bright); }
  .one { display: flex; align-items: center; gap: 0.875rem; padding: 0.625rem 1rem; min-height: 3.625rem; border-radius: 1rem; background: var(--soft); margin-top: 0.5rem; cursor: pointer; } .one:hover { background: var(--softer); } .one input { width: 1.375rem; height: 1.375rem; } small::first-letter { text-transform: uppercase; } small { display: block; color: var(--muted); font-size: 0.8125rem; }
  .which { margin: 0.5rem 0; color: var(--muted); } .pair { display: grid; grid-template-columns: 1fr 1fr; gap: 0.625rem; } .pair button { display: flex; align-items: center; gap: 0.875rem; padding: 0.625rem; border: 0; border-radius: 1.125rem; background: var(--field); box-shadow: inset 0 0 0 1px var(--field-line); text-align: left; min-width: 0; } .pair [aria-checked="true"] { box-shadow: inset 0 0 0 2.5px var(--accent); }
  .pic { flex: none; width: 8.5rem; aspect-ratio: 3 / 2; border-radius: 0.6875rem; overflow: hidden; background: var(--tile); } .pic img { display: block; width: 100%; height: 100%; object-fit: cover; }
  aside { border-radius: 1.375rem; background: var(--stage); padding: 1rem; display: grid; gap: 0.75rem; justify-items: center; } aside > img { max-width: 100%; max-height: min(46vh, 31.25rem); border-radius: 0.75rem; } aside .field { width: 100%; }
  footer { display: flex; align-items: center; gap: 0.625rem; margin-top: 1.25rem; } footer .hint { flex: 1; } footer .btn { display: inline-flex; align-items: center; gap: 0.5rem; min-height: 2.75rem; padding: 0 1.25rem; margin: 0; }
  @media (max-width: 860px) { .two { grid-template-columns: minmax(0, 1fr); } .list { max-height: none; } aside { order: -1; } aside > img { max-height: 30vh; } .pair { grid-template-columns: 1fr; } footer { flex-wrap: wrap; } footer .hint { flex: 1 1 100%; } footer .btn { flex: 1; justify-content: center; } }
</style>
