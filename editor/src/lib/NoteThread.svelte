<script lang="ts">
  import { ago } from "./ago";
  import { editor } from "./editor.svelte";
  import Face from "./Face.svelte";
  import Icon from "./Icon.svelte";
  import { online } from "./online.svelte";
  import { panels } from "./panels.svelte";
  import type { Note, Person } from "./server";

  /** One comment and its answers, beside its pin. Without a note, a new one is written. */
  const { note, x, y }: { note: Note | null; x: number; y: number } = $props();
  let words = $state(""), busy = $state(false), editing = $state(""), changed = $state(""), sure = $state(""), people = $state.raw<Person[]>([]), high = $state(200);
  const answers = $derived(note ? online.notes.filter((n) => n.parent === note.id) : []);
  const can = $derived(!!online.me && (online.project?.role ?? 0) >= 2);
  const where = $derived.by(() => { const at = note ?? (online.note && !("id" in online.note) ? online.note : null), n = at?.node && editor.part(at.screen || editor.at)?.nodes?.find((o) => o.id === at.node); return n ? n.name || n.look.text?.slice(0, 30) || "a layer" : editor.many && at?.screen ? editor.nameOf(at.screen) : ""; });
  const typed = $derived(/(?:^|\s)@([\p{L}\p{N}]*)$/u.exec(words)?.[1]);
  const found = $derived(typed === undefined ? [] : people.filter((p) => p.id && p.id !== online.me?.id && !p.asks && p.name!.toLowerCase().startsWith(typed.toLowerCase())).slice(0, 5));
  $effect(() => { if (can) online.folk().then((p) => (people = p)); });
  const W = 288, left = $derived(Math.max(8, Math.min(panels.area.width - W - 8, x + 44 + W > panels.area.width - editor.room.r ? x - W - 14 : x + 44))), top = $derived(Math.max(72, Math.min(panels.area.height - high - 12, y - 40)));

  async function send() {
    const body = words.trim();
    if (!body || busy) return;
    busy = true;
    const mentions = people.filter((p) => p.id && p.name && body.includes(`@${p.name}`)).map((p) => p.id!), fresh = online.note && !("id" in online.note) ? online.note : {};
    try { const id = await online.say(body, note ? { parent: note.id, mentions } : { ...fresh, mentions }); words = ""; if (!note) online.note = { id }; } catch (e) { online.tell(e); } finally { busy = false; }
  }
  const run = async (job: Promise<unknown>) => { try { await job; } catch (e) { online.tell(e); } };
  function finish() { note && run(online.changeNote(note.id, { done: !note.done })); if (!note?.done) online.note = null; }
  const focus = (el: HTMLElement) => el.focus();
</script>

<!-- svelte-ignore a11y_no_static_element_interactions, a11y_no_noninteractive_element_interactions -->
<div class="thread" class:phone={panels.phone} role="group" aria-label="Comment" bind:clientHeight={high} style:left={panels.phone ? undefined : `${left}px`} style:top={panels.phone ? undefined : `${top}px`} onkeydown={(e) => { if (e.key !== "Escape") e.stopPropagation(); }}>
  <header><b>{note ? (where ? `On ${where}` : "Comment") : where ? `Comment on ${where}` : "New comment"}</b>
    {#if note && can}<button class="tiny" aria-label={note.done ? "Open it again" : "Mark as done"} title={note.done ? "Open it again" : "Mark as done"} onclick={finish}><Icon name={note.done ? "undo" : "check"} /></button>{/if}
    <button class="tiny" aria-label="Close" onclick={() => (online.note = null)}><Icon name="close" /></button></header>
  {#if note}<div class="all">{#each [note, ...answers] as n (n.id)}
    <article><Face name={n.name} who={n.userId ?? n.name} size={26} /><div><b>{n.name}</b> <small>{ago(n.at)}{n.edited ? ", changed" : ""}</small>
      {#if editing === n.id}<textarea aria-label="Your comment" bind:value={changed} use:focus></textarea><div class="acts"><button class="link" onclick={() => { editing = ""; if (changed.trim() && changed !== n.body) run(online.changeNote(n.id, { body: changed })); }}>Save</button><button class="link" onclick={() => (editing = "")}>Cancel</button></div>
      {:else}<p>{n.body}</p>{#if online.me && (n.userId === online.me.id || online.project?.role === 4)}<div class="acts">{#if n.userId === online.me.id}<button class="link" onclick={() => { editing = n.id; changed = n.body; }}>Change</button>{/if}<button class="link" class:sure={sure === n.id} onclick={() => { if (sure !== n.id) return void (sure = n.id); run(online.dropNote(n.id)); }}>{sure === n.id ? (n.id === note.id && answers.length ? "Delete it and its answers?" : "Sure? No undo") : "Delete"}</button></div>{/if}{/if}</div></article>
  {/each}</div>{/if}
  {#if can}
    {#if found.length}<div class="names" role="listbox" aria-label="People">{#each found as p (p.id)}<button role="option" aria-selected="false" onclick={() => { words = words.replace(/@[\p{L}\p{N}]*$/u, `@${p.name} `); }}><Face name={p.name!} who={p.id} size={22} />{p.name}</button>{/each}</div>{/if}
    <form onsubmit={(e) => { e.preventDefault(); send(); }}><label class="field"><textarea rows="1" aria-label={note ? "Reply" : "Your comment"} placeholder={note ? "Reply, or @ someone" : "Say something, or @ someone"} bind:value={words} use:focus onkeydown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(); } }}></textarea></label><button class="btn main" disabled={busy || !words.trim()}>Send</button></form>
  {:else if !online.me}<p class="hint">Sign in to answer.</p>{/if}
</div>

<style>
  .thread { position: absolute; pointer-events: auto; width: 18rem; padding: 0.625rem 0.75rem 0.75rem; border-radius: 1.25rem; background: var(--dialog); box-shadow: 0 0 0 1px var(--field-line), 0 1rem 2.5rem -0.75rem rgb(20 8 26 / 0.45); z-index: 4; animation: in 0.14s ease-out; } @keyframes in { from { opacity: 0; translate: 0 0.375rem; } }
  header { display: flex; align-items: center; gap: 0.25rem; } header b { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; padding-left: 0.25rem; }
  .all { max-height: 16rem; overflow: auto; margin: 0 -0.25rem; padding: 0 0.25rem; } article { display: grid; grid-template-columns: auto 1fr; gap: 0.625rem; padding: 0.5rem 0; line-height: 1.4; } article p { margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; } small { color: var(--muted); }
  form { display: flex; gap: 0.5rem; margin-top: 0.5rem; align-items: end; } .field { flex: 1; border-radius: 0.875rem; } textarea, textarea:focus { width: 100%; border: 0; border-radius: 0; box-shadow: none; background: none; color: var(--bright); resize: none; field-sizing: content; max-height: 8rem; min-height: 1.25rem; padding: 0.5rem 0; font: inherit; } textarea:focus { outline: none; } article textarea { background: var(--field); border-radius: 0.625rem; padding: 0.5rem; }
  .acts { display: flex; gap: 0.75rem; } .link { border: 0; background: none; padding: 0; font-size: 0.75rem; font-weight: 600; color: var(--muted); } .link:hover { color: var(--bright); } .sure { color: var(--danger); }
  .names { display: grid; margin: 0.375rem 0; background: var(--soft); border-radius: 0.875rem; padding: 0.25rem; } .names button { display: flex; align-items: center; gap: 0.5rem; border: 0; background: none; border-radius: 0.625rem; min-height: 2.125rem; padding: 0 0.5rem; font-weight: 600; color: var(--bright); } .names button:hover { background: var(--softer); }
  .phone { position: fixed; left: 0; right: 0; bottom: 0; width: auto; border-radius: 1.75rem 1.75rem 0 0; padding: 1rem 1rem calc(1rem + env(safe-area-inset-bottom)); z-index: 30; } .phone .tiny { width: 2.75rem; height: 2.75rem; } .phone .btn, .phone .field { min-height: 2.75rem; } .phone textarea { font-size: 1rem; }
</style>
