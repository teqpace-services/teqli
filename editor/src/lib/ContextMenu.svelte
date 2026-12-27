<script lang="ts">
  import { onMount } from "svelte";
  import { lifeName } from "./alive";
  import { type Command, usable } from "./commands";
  import { editor } from "./editor.svelte";
  import Icon from "./Icon.svelte";
  import type { Entry } from "./menus";
  import { find, holderOf } from "./model";
  import Thumb from "./Thumb.svelte";
  import { keyText } from "./tools";

  const { all, life }: { all: Command[]; life: () => void } = $props();
  const at = editor.menuAt!;
  const ON = [["ask"], ["copy", "paste", "duplicate", "remove"], ["copy-png", "copy-svg", "inspect", "export-this"], ["copy-style", "paste-style", "alike"], ["up", "top", "down", "bottom-most"], ["group", "ungroup", "frame", "layout", "component", "detach", "apart", "mask", "unmask", "points"], ["unite", "subtract", "intersect", "exclude"], ["spread-x", "spread-y"], ["names", "hide", "lock", "zoom-to"]];
  const MANY = [["ask"], ["copy", "paste", "duplicate", "remove"], ["copy-png", "copy-svg", "export-this"], ["group", "frame", "layout", "spread-x", "spread-y"], ["unite", "subtract", "intersect", "exclude", "mask"], ["up", "top", "down", "bottom-most"], ["hide", "lock"]];
  const OFF = [["ask"], ["paste", "all"], ["picture", "template"], ["fit", "zoom-full", "rulers", "bare"], ["play", "share"]];
  const picks = editor.selected.length;
  const name = (c: Command) => (c.id === "hide" ? (editor.selected.every((n) => n.look.opacity === 0) ? "Show" : "Hide") : c.id === "lock" ? (editor.selected.every((n) => n.lock) ? "Unlock" : "Lock") : c.id === "bare" ? (editor.bare ? "Show the panels" : "Hide the panels") : c.id === "paste" && at.on ? "Paste here" : c.name);
  const groups: Entry[][] = $derived((at.items ?? (picks > 1 ? MANY : picks ? ON : OFF).map((g) => g.map((id) => all.find((c) => c.id === id)!).filter(usable).map((c) => ({ name: name(c), icon: c.icon, keys: c.keys, run: c.id === "paste" && at.on ? () => editor.paste(at.on) : c.id === "alike" ? () => { c.run(); Object.assign(editor.menuAt!, { x: at.x, y: at.y }); } : c.run })))).filter((g) => g.length));
  const each = $derived(!at.items && picks > 1 ? all.find((c) => c.id === "each")! : null);
  const under = at.under.map((id) => find(editor.doc, id)).filter((n) => !!n);
  let box: HTMLElement;
  let x = $state(at.x), y = $state(at.y);

  const items = () => [...box.querySelectorAll("button")];
  onMount(() => {
    const was = document.activeElement as HTMLElement | null;
    // Beside an open dialog nothing outside it can be clicked, so the menu goes in with it.
    document.querySelector("dialog[open]")?.append(box);
    x = Math.max(8, Math.min(at.x, innerWidth - box.offsetWidth - 8));
    y = Math.max(8, Math.min(at.y, innerHeight - box.offsetHeight - 8));
    if (at.field) return; // the words keep the cursor
    box.focus();
    return () => { if (document.activeElement === document.body || box.contains(document.activeElement)) was?.focus?.(); };
  });
  const close = () => (editor.menuAt = null);
  function run(job: () => unknown) { close(); job(); }
  function onkeydown(e: KeyboardEvent) {
    e.stopPropagation();
    const list = items(), i = list.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === "Escape" || e.key === "Tab") { e.preventDefault(); close(); }
    else if (e.key === "ArrowDown") { e.preventDefault(); list[(i + 1) % list.length].focus(); }
    else if (e.key === "ArrowUp") { e.preventDefault(); list.at(i <= 0 ? -1 : i - 1)!.focus(); }
  }
</script>

<svelte:window onkeydowncapture={(e) => { if (at.field) { if (e.key === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); } close(); } }} onpointerdowncapture={(e) => { if (!box.contains(e.target as Node)) close(); }} onblur={close} onresize={close} onwheel={(e) => { if (!box.contains(e.target as Node)) close(); }} />

<div class="menu" role="menu" tabindex="-1" aria-label="What to do with this" bind:this={box} style:left="{x}px" style:top="{y}px" {onkeydown} onmousedown={(e) => e.preventDefault()} oncontextmenu={(e) => { e.preventDefault(); e.stopPropagation(); }}>
  {#if each}<button class="life" role="menuitem" onclick={() => run(each.run)}><i></i><span>{each.name}</span></button><hr />{/if}
  {#if editor.one && !at.items}<button class="life" role="menuitem" onclick={() => run(life)}><i></i><span>{lifeName(editor.one) ? "Change its life" : "Bring it to life"}</span></button><hr />{/if}
  {#each groups as g, i}
    {#if i}<hr />{/if}
    {#each g as c (c.name)}<button role="menuitem" onclick={() => run(c.run)}>{#if c.colour}<b style:background={c.colour}></b>{:else if c.icon}<Icon name={c.icon} two />{:else}<em></em>{/if}<span>{c.name}</span>{#if c.keys}<kbd>{keyText(c.keys)}</kbd>{/if}</button>{/each}
  {/each}
  {#if under.length > 1}
    <hr /><p>Under the pointer</p>
    {#each under.slice(0, 7) as n (n.id)}<button role="menuitem" onpointerenter={() => (editor.hover = n.id)} onclick={() => run(() => { editor.inside = holderOf(editor.doc, n)?.id ?? ""; editor.select([n.id]); })}><Thumb doc={editor.doc} node={n} size={18} /><span>{n.name}</span></button>{/each}
  {/if}
</div>

<style>
  .menu { position: fixed; z-index: 60; width: 15.875rem; max-height: calc(100vh - 1rem); overflow: auto; padding: 0.375rem; border-radius: 1.125rem; background: var(--dialog); box-shadow: 0 0 0 1px var(--line), var(--shadow); outline: none; animation: in 0.12s ease-out; }
  @keyframes in { from { opacity: 0; transform: scale(0.97); } }
  button { display: flex; align-items: center; gap: 0.625rem; width: 100%; border: 0; background: none; border-radius: 0.625rem; padding: 0.375rem 0.625rem; min-height: 2.0625rem; text-align: left; color: var(--bright); }
  button:hover, button:focus { background: var(--soft); outline: none; }
  button > :global(svg:not(.art)) { width: 1.0625rem; height: 1.0625rem; color: var(--steel); flex: none; }
  b { width: 1.0625rem; height: 1.0625rem; border-radius: 0.375rem; flex: none; box-shadow: inset 0 0 0 1px rgb(128 110 140 / 0.5); }
  em { width: 1.0625rem; flex: none; }
  span { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  hr { border: 0; border-top: 1px solid var(--line); margin: 0.3125rem 0.625rem; }
  p { margin: 0.25rem 0.625rem; font-size: 0.75rem; color: var(--muted); }
  .life { font-weight: 700; }
  i { width: 0.5625rem; height: 0.5625rem; margin: 0 0.25rem; border-radius: 50%; background: var(--accent); box-shadow: 0 0 0 0.25rem var(--glow); }
</style>
