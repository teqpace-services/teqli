<script lang="ts">
  import type { Ask } from "./ask-words";
  import { asks } from "./asks.svelte";
  import { chat } from "./chat.svelte";
  import { editor } from "./editor.svelte";
  import Icon from "./Icon.svelte";
  import { boxOf } from "./model";
  import { onScreen, spot } from "./on-screen";
  import { panels } from "./panels.svelte";

  /** Over the canvas: comments for Claude, each at what it is about, and the one being written. */
  let high = $state(150);
  const small = $derived(panels.area.width < 520);
  const node = (a: Ask) => (a.nodes.length === 1 ? editor.part(a.screen)?.nodes?.find((n) => n.id === a.nodes[0]) : undefined);
  // It stays on its layer when that moves: where in the layer it was pressed is worked out once.
  const inside = new Map<string, [number, number]>();
  function placed(a: Ask): [number, number] | null {
    const s = spot(a.screen), n = node(a);
    if (!s) return null;
    if (!n) return onScreen(s.x + a.x, s.y + a.y);
    const b = boxOf(n);
    if (!inside.has(a.id)) inside.set(a.id, [Math.min(1, Math.max(0, (a.x - b.x) / (b.width || 1))), Math.min(1, Math.max(0, (a.y - b.y) / (b.height || 1)))]);
    const [fx, fy] = inside.get(a.id)!;
    return onScreen(s.x + b.x + fx * b.width, s.y + b.y + fy * b.height);
  }
  const pins = $derived(asks.waiting.filter((a) => a.id !== asks.open?.id).flatMap((a) => { const at = placed(a); return at ? [{ a, at }] : []; }));
  const at = $derived(asks.open && placed(asks.open));
  const others = $derived(asks.waiting.filter((a) => a.id !== asks.open?.id).length);
  const name = $derived.by(() => { const a = asks.open; if (!a) return ""; const n = node(a); return n ? n.name || n.look.text?.slice(0, 30) || "this layer" : a.nodes.length > 1 ? `${a.nodes.length} layers` : "this spot"; });
  const W = 304, room = $derived(editor.room);
  /** Under what it is about, or over it, so that stays in sight. */
  const left = $derived(at ? Math.max(room.l + 8, Math.min(panels.area.width - room.r - W - 8, at[0] - W / 2)) : 0);
  const top = $derived.by(() => {
    const a = asks.open, s = a && spot(a.screen), n = a && node(a);
    if (!at || !s) return 0;
    const b = n && boxOf(n), over = b ? Math.min(at[1] - 32, onScreen(0, s.y + b.y)[1]) : at[1] - 32, below = b ? Math.max(at[1], onScreen(0, s.y + b.y + b.height)[1]) : at[1], low = panels.phone ? 64 : 120, most = panels.area.height - high - (panels.phone ? 12 : 76);
    return below + 12 <= most ? Math.max(low, below + 12) : over - high - 12 >= low ? over - high - 12 : Math.max(low, Math.min(most, at[1] + 12));
  });

  // Another tool, or playing it, ends commenting.
  $effect(() => { if (asks.on && (editor.tool !== "select" || editor.playing)) asks.stop(); });
  const send = () => { asks.stop(); chat.send(); };
  const focus = (el: HTMLTextAreaElement) => { el.focus(); el.setSelectionRange(el.value.length, el.value.length); };
  function keys(e: KeyboardEvent) {
    e.stopPropagation();
    if (e.key === "Escape") asks.keep();
    else if (e.key === "Enter" && !e.shiftKey && !e.isComposing && e.target instanceof HTMLTextAreaElement) { e.preventDefault(); if (asks.open?.words.trim()) send(); }
  }
</script>

<div class="asks">
  {#each pins as { a, at }, i (a.id)}<button class="pin" aria-label="Comment for Claude: {a.words}" title={a.words} style:left="{at[0]}px" style:top="{at[1]}px" disabled={asks.sending} onclick={() => asks.edit(a)}>{i + 1}</button>{/each}
  {#if at}<i class="pin new" style:left="{at[0]}px" style:top="{at[1]}px"><Icon name="comment" /></i>{/if}
  {#if (asks.on || asks.waiting.length) && !(small && asks.open)}
    <div class="bar" role="status"><span>{asks.sending ? "Sending…" : asks.waiting.length ? `${asks.waiting.length} ${asks.waiting.length === 1 ? "comment" : "comments"} for Claude` : "Press anything to comment on it"}</span>
      {#if asks.waiting.length && !asks.open}<button class="go" disabled={asks.sending} onclick={send}>Send</button>{/if}
      {#if asks.on}<button class="end" aria-label="Stop commenting" onclick={() => asks.stop()}><Icon name="close" /></button>{/if}</div>
  {/if}
  {#if asks.open}{#key asks.open.id}
    <!-- svelte-ignore a11y_no_static_element_interactions, a11y_no_noninteractive_element_interactions -->
    <div class="ask" class:phone={small} role="group" aria-label="Comment for Claude" bind:clientHeight={high} style:left={small ? undefined : `${left}px`} style:top={small ? undefined : `${top}px`} onkeydown={keys}>
      <header><b>Ask Claude about {name}</b>
        {#if asks.waiting.some((w) => w.id === asks.open?.id)}<button class="tiny" aria-label="Delete this comment" title="Delete this comment" onclick={() => asks.drop([asks.open!.id])}><Icon name="trash" /></button>{/if}
        <button class="tiny" aria-label="Close" onclick={() => asks.keep()}><Icon name="close" /></button></header>
      <label class="field"><textarea rows="2" maxlength="2000" aria-label="What should change" placeholder="What should change?" bind:value={asks.open.words} use:focus></textarea></label>
      <footer><button class="btn" disabled={!asks.open.words.trim()} onclick={() => { asks.keep(); asks.on = true; }}>Add another</button><button class="btn main" disabled={!asks.open.words.trim() || asks.sending} onclick={send}>{others ? `Send all ${others + 1}` : "Send to Claude"}</button></footer>
    </div>{/key}{/if}
</div>

<style>
  .asks { position: absolute; inset: 0; pointer-events: none; overflow: hidden; z-index: 4; }
  .pin { position: absolute; pointer-events: auto; width: 1.875rem; height: 1.875rem; padding: 0; border: 0; border-radius: 50% 50% 50% 0.1875rem; translate: 0 -100%; display: grid; place-items: center; background: var(--accent); color: var(--accent-ink); font-weight: 700; font-size: 0.8125rem; box-shadow: 0 0 0 2px var(--dialog), 0 0.375rem 1rem -0.25rem rgb(0 0 0 / 0.5); } .pin:hover { filter: brightness(1.08); } .new { pointer-events: none; } .pin :global(svg) { width: 1.0625rem; height: 1.0625rem; }
  .bar { position: absolute; pointer-events: auto; top: 4.75rem; left: 50%; translate: -50% 0; display: flex; align-items: center; gap: 0.5rem; min-height: 2.5rem; padding: 0.25rem 0.375rem 0.25rem 1rem; border-radius: 2rem; background: var(--on); color: var(--on-ink); font-weight: 600; white-space: nowrap; box-shadow: var(--shadow); } .bar span:last-child { padding-right: 0.625rem; }
  .go { border: 0; border-radius: 2rem; min-height: 2rem; padding: 0 0.875rem; background: var(--accent); color: var(--accent-ink); font-weight: 700; } .end { border: 0; background: none; color: inherit; width: 2rem; height: 2rem; border-radius: 50%; display: grid; place-items: center; } .end :global(svg) { width: 1rem; height: 1rem; }
  .ask { position: absolute; pointer-events: auto; width: 19rem; padding: 0.625rem 0.75rem 0.75rem; border-radius: 1.25rem; background: var(--dialog); box-shadow: 0 0 0 1px var(--field-line), 0 1rem 2.5rem -0.75rem rgb(20 8 26 / 0.45); animation: in 0.14s ease-out; } @keyframes in { from { opacity: 0; translate: 0 0.375rem; } }
  header { display: flex; align-items: center; gap: 0.25rem; } header b { flex: 1; min-width: 0; padding-left: 0.25rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--bright); }
  .field { display: block; margin: 0.375rem 0 0.625rem; border-radius: 0.875rem; } textarea, textarea:focus { display: block; width: 100%; border: 0; border-radius: 0; box-shadow: none; outline: none; background: none; color: var(--bright); resize: none; field-sizing: content; min-height: 3rem; max-height: 10rem; padding: 0.5rem 0; font: inherit; }
  footer { display: flex; justify-content: flex-end; gap: 0.5rem; }
  .phone { left: 0.5rem; right: 0.5rem; bottom: 0.5rem; width: auto; } .phone .tiny { width: 2.75rem; height: 2.75rem; } .phone .btn { min-height: 2.75rem; flex: 1; } .phone textarea { font-size: 1rem; }
  @media (max-width: 860px) { .bar { top: 0.75rem; } .go, .end { min-height: 2.75rem; min-width: 2.75rem; } }
</style>
