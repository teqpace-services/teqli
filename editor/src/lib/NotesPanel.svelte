<script lang="ts">
  import { ago } from "./ago";
  import { editor } from "./editor.svelte";
  import Face from "./Face.svelte";
  import Icon from "./Icon.svelte";
  import { online } from "./online.svelte";
  import { panels } from "./panels.svelte";
  import type { Note } from "./server";

  let tab = $state<"open" | "done" | "mine">("open");
  const tops = $derived(online.notes.filter((n) => !n.parent));
  const of = (n: Note) => online.notes.filter((a) => a.parent === n.id);
  const mine = (n: Note) => n.userId === online.me?.id || of(n).some((a) => a.userId === online.me?.id || a.body.includes(`@${online.me?.name}`)) || n.body.includes(`@${online.me?.name}`);
  const open = $derived(tops.filter((n) => !n.done).length);
  const list = $derived(tops.filter((n) => (tab === "done" ? n.done : !n.done && (tab === "open" || mine(n)))).toReversed());
  const place = (n: Note) => { const p = editor.part(n.screen || editor.at), l = n.node && p?.nodes?.find((o) => o.id === n.node), c = of(n).length; return [l ? `On ${l.name || l.look.text?.slice(0, 24) || "a layer"}` : editor.many && p ? `On ${p.board.name}` : "", c ? `${c} ${c === 1 ? "reply" : "replies"}` : ""].filter(Boolean).join(" · "); };
  function go(n: Note) { if (n.screen && n.screen !== editor.at && editor.others[n.screen]) editor.go(n.screen); if (panels.phone) online.notesShown = false; online.note = { id: n.id }; }
</script>

<header data-grab><h2>Comments</h2><button class="tiny" aria-label="Close Comments" onclick={() => (online.notesShown = false)}><Icon name="close" /></button></header>
<div class="tabs" role="tablist" aria-label="Which comments">{#each [["open", open ? `Open · ${open}` : "Open"], ["done", "Done"], ["mine", "Mine"]] as const as [id, name]}<button role="tab" aria-selected={tab === id} onclick={() => (tab = id)}>{name}</button>{/each}</div>
{#each list as n (n.id)}<button class="note" class:on={online.note && "id" in online.note && online.note.id === n.id} onclick={() => go(n)}><Face name={n.name} who={n.userId ?? n.name} size={28} /><span><b>{n.name}</b> <small>{ago(n.at)}</small><em>{n.body}</em><small>{place(n)}</small></span></button>
{:else}<p class="hint">{tab === "done" ? "Nothing is done yet." : tab === "mine" ? "Nothing for you right now." : "No comments yet."}</p>{/each}
{#if (online.project?.role ?? 0) >= 2 && online.me}<div class="foot"><button class="btn" class:on={online.noting} onclick={() => { online.noting = !online.noting; online.note = null; if (panels.phone) online.notesShown = false; }}><Icon name="comment" />Leave a comment</button>{#if !panels.phone}<p class="hint">Or press C, then click anywhere.</p>{/if}</div>{/if}

<style>
  header { position: sticky; top: 0; display: flex; align-items: center; padding: 0.875rem 0.625rem 0.5rem 1.125rem; background: var(--dialog); z-index: 2; } h2 { flex: 1; margin: 0; font-size: 1.0625rem; }
  .tabs { display: flex; background: var(--menu); border-radius: 2rem; padding: 0.25rem; margin: 0 0.875rem 0.5rem; } .tabs button { flex: 1; min-height: 2rem; border: 0; border-radius: 2rem; background: none; color: var(--muted); font-weight: 600; } .tabs [aria-selected="true"] { background: var(--on); color: var(--on-ink); }
  .note { display: grid; grid-template-columns: auto 1fr; gap: 0.625rem; width: calc(100% - 1rem); margin: 2px 0.5rem; padding: 0.625rem; border: 0; border-radius: 1rem; background: none; text-align: left; line-height: 1.4; } .note:hover, .on { background: var(--soft); } .note em { display: -webkit-box; -webkit-line-clamp: 3; line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; font-style: normal; color: var(--bright); overflow-wrap: anywhere; } small { color: var(--muted); }
  .hint { padding: 0.5rem 1.25rem; } .foot { padding: 0.75rem 0.875rem 1rem; } .foot .btn { width: 100%; display: flex; align-items: center; justify-content: center; gap: 0.5rem; min-height: 2.375rem; } .foot .hint { text-align: center; padding: 0; }
  @media (max-width: 860px) { .tiny { width: 2.75rem; height: 2.75rem; } .tabs button, .foot .btn { min-height: 2.75rem; } }
</style>
