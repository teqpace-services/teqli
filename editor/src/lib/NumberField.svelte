<script lang="ts">
  import { editor } from "./editor.svelte";
  import type { Entry } from "./menus";
  import { uid } from "./model";
  import { sum } from "./sum";

  /** `usual` is what it starts as. `prop` is the look property, when it can follow a shared number. */
  interface Props { label: string; value: number; name?: string; min?: number; max?: number; step?: number; usual?: number; prop?: string; set: (v: number) => void }
  let { label, value, name = label, min = -100000, max = 100000, step = 1, usual, prop, set }: Props = $props();
  const shown = $derived(Math.round(value * 100) / 100);
  const within = (v: number) => Math.min(max, Math.max(min, Math.round(v * 1000) / 1000));

  /** Plain numbers and sums: 120*2, 50%, 300/4+8. */
  function commit(e: Event & { currentTarget: HTMLInputElement }) {
    const v = sum(e.currentTarget.value, value);
    if (v !== null) set(within(v));
    e.currentTarget.value = String(shown);
  }
  function keys(e: KeyboardEvent & { currentTarget: HTMLInputElement }) {
    if (e.key === "Enter") { const el = e.currentTarget; el.blur(); el.focus(); el.select(); }
    const by = e.key === "ArrowUp" ? 1 : e.key === "ArrowDown" ? -1 : 0;
    if (!by) return;
    e.preventDefault();
    set(within((sum(e.currentTarget.value, value) ?? value) + by * step * (e.shiftKey ? 10 : 1)));
  }

  const follows = $derived(prop ? editor.following(prop) : undefined);
  function menu(e: MouseEvent) {
    e.preventDefault(); e.stopPropagation();
    const shared = prop ? (editor.doc.tokens ?? []).filter((t) => t.type === "number" && t.id !== follows) : [];
    const items: Entry[][] = [
      [{ name: `Copy ${shown}`, icon: "copy", run: () => navigator.clipboard?.writeText(String(shown)).catch(() => editor.say("This browser wouldn't copy it.")) },
        { name: "Paste", icon: "paste", run: async () => { const v = sum((await navigator.clipboard?.readText().catch(() => "")) ?? "", value); if (v !== null) set(within(v)); else editor.say("Copy a number first."); } }],
      [...(usual !== undefined && value !== usual ? [{ name: `Back to the usual, ${usual}`, icon: "undo" as const, run: () => set(usual!) }] : []),
        ...shared.map((t) => ({ name: `Follow ${t.name}, ${t.value}`, icon: "follow" as const, run: () => editor.follow(prop!, t.id) })),
        ...(prop && follows ? [{ name: "Stop following the shared number", icon: "detach" as const, run: () => editor.follow(prop!, "") }] : []),
        ...(prop && !follows ? [{ name: "Make it a shared number", icon: "follow" as const, run: () => { const id = uid("t"), v = value; editor.change((d) => { d.tokens ??= []; d.tokens.push({ id, type: "number", name: name, value: v }); }); editor.follow(prop!, id); } }] : [])],
    ];
    editor.menuAt = { x: e.clientX, y: e.clientY, under: [], items };
  }

  /** Drag the label sideways to change the number. */
  let dragged = false;
  function scrub(e: PointerEvent & { currentTarget: HTMLElement }) {
    if (e.button || e.pointerType === "touch") return;
    const el = e.currentTarget, x0 = e.clientX, v0 = value;
    dragged = false;
    el.setPointerCapture(e.pointerId);
    const move = (m: PointerEvent) => {
      const dx = m.clientX - x0;
      if (!dragged && Math.abs(dx) < 3) return;
      dragged = true;
      set(within(v0 + Math.round(dx / (step < 1 ? 4 : 1)) * step * (m.shiftKey ? 10 : 1)));
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("lostpointercapture", () => el.removeEventListener("pointermove", move), { once: true });
  }
</script>

<label class="field" class:follows oncontextmenu={menu}><!-- svelte-ignore a11y_no_static_element_interactions, a11y_click_events_have_key_events -->
  <span title="{name}. Drag to change" onpointerdown={scrub} onclick={(e) => { if (dragged) e.preventDefault(); }}>{label}</span>
  <input inputmode="decimal" autocomplete="off" aria-label={name} value={shown} onchange={commit} onkeydown={keys} onfocus={(e) => e.currentTarget.select()} /></label>

<style>
  span { cursor: ew-resize; touch-action: none; user-select: none; -webkit-user-select: none; align-self: stretch; display: flex; align-items: center; }
  .follows input { color: var(--part); }
  span:hover { color: var(--bright); }
</style>
