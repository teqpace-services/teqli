<script lang="ts">
  import { lifeName } from "./alive";
    import { editor } from "./editor.svelte";
  import Icon from "./Icon.svelte";
  import { find, holderOf, holds, isHidden, isLocked, type TeqNode, withParts } from "./model";
  import type { Entry } from "./menus";
  import PanelHead from "./PanelHead.svelte";
  import { nameField, openMenu, pageMenu, pickAll, screenMenu } from "./screen-menu";
  import Thumb from "./Thumb.svelte";

  let renaming = $state(""), closed = $state<string[]>([]), search = $state("");
  let list = $state<HTMLUListElement>();

  /** Front first, like the stack looks, with what's in a group under it. */
  const rows = $derived.by(() => {
    const words = search.trim().toLowerCase();
    if (words) return [...(editor.doc.nodes ?? [])].reverse().filter((n) => !n.part && about(n).includes(words));
    const kids = new Map<string, TeqNode[]>(), out: TeqNode[] = [];
    for (const n of editor.doc.nodes ?? []) {
      if (n.part) continue;
      const key = find(editor.doc, n.rig?.parent)?.id ?? "";
      kids.set(key, [n, ...(kids.get(key) ?? [])]);
    }
    const add = (key: string) => { for (const n of kids.get(key) ?? []) { out.push(n); if (!closed.includes(n.id)) add(n.id); } };
    add("");
    return out;
  });
  const alive = (n: TeqNode) => !!(n.behavior || n.tracks?.length);
  const about = (n: TeqNode) => [n.name, n.element ? `${n.element.kind} element ${Object.values(n.element.props ?? {}).filter((v) => typeof v === "string").join(" ")}` : n.type, n.look.text, n.component && "component", n.instance && "copy", alive(n) && "alive", n.look.opacity === 0 && "hidden", n.lock && "locked"].filter(Boolean).join(" ").toLowerCase();
  const parents = $derived(new Set((editor.doc.nodes ?? []).filter((n) => !n.part).map((n) => n.rig?.parent)));
  const holders = $derived((editor.doc.nodes ?? []).filter((n) => parents.has(n.id)).map((n) => n.id));

  let last = "";
  function choose(e: MouseEvent, n: TeqNode) {
    if (moved) return;
    const from = rows.findIndex((r) => r.id === last), to = rows.indexOf(n);
    if (e.shiftKey && from >= 0 && editor.selection.length) return editor.select([...new Set([...editor.selection, ...rows.slice(Math.min(from, to), Math.max(from, to) + 1).map((r) => r.id)])]);
    last = n.id;
    const add = e.metaKey || e.ctrlKey || e.shiftKey;
    if (!add) editor.inside = holderOf(editor.doc, n)?.id ?? "";
    editor.select([n.id], add);
  }
  function depth(n: TeqNode) {
    if (search.trim()) return 0;
    let d = 0;
    for (let p = n.rig && find(editor.doc, n.rig.parent); p && d < 6; p = p.rig && find(editor.doc, p.rig.parent)) d++;
    return d;
  }
  function rename(n: TeqNode, name: string) {
    if (renaming !== n.id) return;
    renaming = "";
    name = name.trim();
    if (name && name !== n.name) editor.change((d) => { find(d, n.id)!.name = name; });
  }
  const focus = (el: HTMLInputElement) => el.select();

  // What's picked on the canvas is brought into view here.
  $effect(() => {
    const id = editor.one?.id;
    if (!id) return;
    last = id;
    for (let p = find(editor.doc, find(editor.doc, id)?.rig?.parent); p; p = find(editor.doc, p.rig?.parent)) { const up = p.id; if (closed.includes(up)) closed = closed.filter((c) => c !== up); }
    requestAnimationFrame(() => list?.querySelector(`[data-layer="${CSS.escape(id)}"]`)?.scrollIntoView({ block: "nearest" }));
  });

  function menu(e: MouseEvent, n: TeqNode) {
    if ((e.target as Element).closest("input")) return;
    e.preventDefault(); e.stopPropagation();
    if (!editor.selection.includes(n.id)) editor.select([n.id]);
    if (editor.selection.length > 1) return void (editor.menuAt = { x: e.clientX, y: e.clientY, under: [] });
    const gone = n.look.opacity === 0, kin = new Set(withParts(editor.doc, [n.id]).map((p) => p.id));
    for (let p = find(editor.doc, n.rig?.parent); p; p = find(editor.doc, p.rig?.parent)) kin.add(p.id);
    const others = (editor.doc.nodes ?? []).filter((o) => !kin.has(o.id) && !o.rig && o.look.opacity !== 0).map((o) => o.id);
    const items: Entry[][] = [
      [{ name: lifeName(n) ? "Change its life" : "Bring it to life", icon: "life", run: () => editor.openLife() }],
      [{ name: "Rename", icon: "pencil", keys: "F2", run: () => (renaming = n.id) }, { name: gone ? "Show" : "Hide", icon: gone ? "eye" : "shut", keys: "mod shift H", run: () => editor.toggleHidden([n.id]) },
        ...(others.length ? [{ name: "Hide all the others", icon: "shut" as const, run: () => editor.toggleHidden(others) }] : []),
        { name: n.lock ? "Unlock" : "Lock", icon: n.lock ? "unlock" : "lock", keys: "mod shift L", run: () => editor.toggleLock([n.id]) }],
      [{ name: "Duplicate", icon: "copy", keys: "mod D", run: editor.duplicate }, { name: "Zoom to it", icon: "search", keys: "shift 2", run: () => editor.closer++ }, { name: "Delete", icon: "trash", keys: "⌫", run: editor.remove }],
    ];
    editor.menuAt = { x: e.clientX, y: e.clientY, under: [], items };
  }

  // ---- dragging to another place --------------------------------------------------
  let moved = $state(false), moving = $state<string[]>([]), over = $state<{ id: string; where: "front" | "behind" | "into" } | null>(null);
  function grab(e: PointerEvent, n: TeqNode) {
    moved = false;
    if (e.button || e.pointerType === "touch" || search.trim() || (e.target as Element).closest(".acts, .fold, input")) return;
    const y0 = e.clientY, ids = editor.selection.includes(n.id) ? [...editor.selection] : [n.id];
    const move = (m: PointerEvent) => {
      if (!moved && Math.abs(m.clientY - y0) < 5) return;
      moved = true; moving = ids;
      const row = document.elementFromPoint(m.clientX, m.clientY)?.closest<HTMLElement>("[data-layer]"), id = row?.dataset.layer;
      if (!row || !id || ids.includes(id)) return void (over = null);
      const r = row.getBoundingClientRect(), at = (m.clientY - r.top) / r.height, into = holds(find(editor.doc, id));
      over = { id, where: into && at > 0.28 && at < 0.72 ? "into" : at < 0.5 ? "front" : "behind" };
    };
    const end = (u: Event) => {
      removeEventListener("pointermove", move); removeEventListener("pointerup", end); removeEventListener("pointercancel", end);
      if (moved && over && u.type === "pointerup") { editor.drop(ids, over.id, over.where); editor.select(ids); }
      moving = []; over = null;
      setTimeout(() => (moved = false));
    };
    addEventListener("pointermove", move); addEventListener("pointerup", end); addEventListener("pointercancel", end);
  }
</script>

<PanelHead title="Layers">
  {#if holders.length}{@const all = holders.every((h) => closed.includes(h))}
    <button class="tiny" aria-label={all ? "Open every group" : "Fold every group"} title={all ? "Open every group" : "Fold every group"} onclick={() => (closed = all ? [] : holders)}><Icon name="fold" /></button>{/if}
  <button class="tiny" title="Bring forward (])" aria-label="Bring forward" disabled={!editor.selection.length} onclick={() => editor.order("up")}><Icon name="up" /></button>
  <button class="tiny" title="Send backward ([)" aria-label="Send backward" disabled={!editor.selection.length} onclick={() => editor.order("down")}><Icon name="down" /></button>
  {#snippet below()}{#if editor.doc.nodes?.length}<label class="field"><Icon name="search" /><input type="search" aria-label="Find a layer" placeholder="Find a layer" bind:value={search} /></label>{/if}{/snippet}
</PanelHead>
<div class="title"><h3>Pages</h3><button class="tiny" aria-label="Add a page" title="Add a page" onclick={() => editor.addPage()}><Icon name="plus" /></button></div>
<ul class="pages">
  {#each editor.pages as p (p.id)}<li class:on={p === editor.page}>
    {#if editor.naming === p.id}<input use:pickAll aria-label="Page name" value={p.name} {...nameField((v) => editor.renamePage(p.id, v))} />
    {:else}<button class="pickit" aria-current={p === editor.page ? "page" : undefined} onclick={() => editor.goPage(p.id)} ondblclick={() => (editor.naming = p.id)} oncontextmenu={(e) => openMenu(e, pageMenu(p.id))}><Icon name="book" /><span>{p.name}</span><small>{p.screens.length}</small></button>{/if}
  </li>{/each}
</ul>
<div class="title"><h3>Screens</h3><button class="tiny" aria-label="Add a screen" title="Add a screen" onclick={() => editor.addScreen()}><Icon name="plus" /></button></div>
<ul class="pages">
  {#each editor.screens as s (s.board.id)}{@const id = s.board.id}<li class:on={id === editor.at && !editor.selection.length} class:here={id === editor.at}>
    {#if editor.naming === id}<input use:pickAll aria-label="Screen name" value={editor.nameOf(id)} {...nameField((v) => editor.renameScreen(id, v))} />
    {:else}<button class="pickit" aria-current={id === editor.at || undefined} aria-label="Screen {editor.nameOf(id)}" onclick={() => { if (!editor.go(id)) { editor.inside = ""; editor.select([]); } }} ondblclick={() => (editor.naming = id)} oncontextmenu={(e) => openMenu(e, screenMenu(id))}><Icon name={s.board.width > s.board.height ? "site" : "phone"} /><span>{editor.nameOf(id)}</span>{#if editor.many && editor.home === id}<em title="The app opens here"><Icon name="home" /></em>{/if}</button>{/if}
  </li>
  {#if id === editor.at}<li class="within">{@render layers()}</li>{/if}{/each}
</ul>
{#snippet layers()}
{#if rows.length}
  <ul bind:this={list} class:moving={moving.length} onpointerleave={() => (editor.hover = "")}>
    {#each rows as n (n.id)}
      {@const d = depth(n)}{@const off = isHidden(editor.doc, n)}{@const held = isLocked(editor.doc, n)}
      <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
      <li data-layer={n.id} class:on={editor.selection.includes(n.id)} class:within={!editor.selection.includes(n.id) && !search && editor.selection.includes(n.rig?.parent ?? "-")} class:hover={editor.hover === n.id} class:off class:taken={moving.includes(n.id)}
        class:front={over?.id === n.id && over.where === "front"} class:behind={over?.id === n.id && over.where === "behind"} class:into={over?.id === n.id && over.where === "into"} style:--d={d}
        onpointerdown={(e) => grab(e, n)} onpointerenter={() => (editor.hover = n.id)} oncontextmenu={(e) => menu(e, n)}>
        {#each { length: d } as _, i}<s style:left="{(17 + i * 15) / 16}rem"></s>{/each}
        {#if renaming === n.id}
          <!-- svelte-ignore a11y_autofocus -->
          <input aria-label="Layer name" value={n.name ?? n.id} autofocus use:focus onblur={(e) => rename(n, e.currentTarget.value)}
            onkeydown={(e) => { if (e.key === "Enter") rename(n, e.currentTarget.value); if (e.key === "Escape") renaming = ""; }} />
        {:else}
          {#if parents.has(n.id) && !search}<button class="fold" class:shut={closed.includes(n.id)} aria-label="{closed.includes(n.id) ? 'Show' : 'Hide'} what's in {n.name}" onclick={() => (closed = closed.includes(n.id) ? closed.filter((c) => c !== n.id) : [...closed, n.id])}><Icon name="caret" /></button>{/if}
          <button class="pickit" aria-pressed={editor.selection.includes(n.id)} class:made={n.component || n.instance} onclick={(e) => choose(e, n)}
            ondblclick={() => (renaming = n.id)} onkeydown={(e) => e.key === "F2" && (renaming = n.id)}>
            <Thumb doc={editor.doc} node={n} size={22} /><span>{n.name ?? n.id}</span>
            {#if alive(n)}<i title="Alive: it moves by itself" aria-label="Alive"></i>{/if}
          </button>
          <div class="acts" class:stay={n.lock || n.look.opacity === 0}>
            <button class:stay={n.lock} class:held aria-pressed={!!n.lock} aria-label="{n.lock ? 'Unlock' : 'Lock'} {n.name}" title={n.lock ? "Unlock" : "Lock, so clicks go through it"} onclick={() => editor.toggleLock([n.id])}><Icon name={n.lock ? "locked" : "unlock"} /></button>
            <button class:stay={n.look.opacity === 0} aria-pressed={n.look.opacity === 0} aria-label="{n.look.opacity === 0 ? 'Show' : 'Hide'} {n.name}" title={n.look.opacity === 0 ? "Show" : "Hide"} onclick={() => editor.toggleHidden([n.id])}><Icon name={n.look.opacity === 0 ? "shut" : "eye"} /></button>
          </div>
        {/if}
      </li>
    {/each}
  </ul>
{:else if search}
  <p class="hint">No layer matches “{search}”.</p>
{:else}
  <p class="hint">Nothing here yet. Pick a shape under the canvas and drag to draw it.</p>
{/if}
{/snippet}

<style>
  .title { display: flex; align-items: center; padding: 0.375rem 0.625rem 2px 1.125rem; } h3 { flex: 1; margin: 0; font-size: 0.875rem; }
  .pages { padding-bottom: 0.375rem; } .pages > li:not(.within) { padding-left: 0.625rem; } .pages > .within { display: block; height: auto; padding: 0 0 0 0.75rem; background: none !important; } .pages .within > :global(ul) { padding: 0 0 0.375rem; }
  .pages .pickit > :global(svg) { width: 1.1875rem; height: 1.1875rem; color: var(--steel); flex: none; } .pages small { color: var(--muted); padding-right: 0.75rem; } .here > .pickit span { color: var(--bright); font-weight: 700; }
  em { padding-right: 0.625rem; } em :global(svg) { width: 1rem; height: 1rem; display: block; color: var(--accent); }
  ul { list-style: none; margin: 0; padding: 0 0.5rem 1.25rem; }
  li { --in: calc(0.375rem + var(--d) * 0.9375rem); display: flex; align-items: center; border-radius: 0.625rem; position: relative; min-width: 0; padding-left: calc(var(--in) + 0.875rem); height: 2.125rem; user-select: none; -webkit-user-select: none; }
  s { position: absolute; top: 0; bottom: 0; width: 1px; background: var(--line); }
  li.hover, li:hover { background: var(--soft); }
  li.within { background: color-mix(in srgb, var(--soft) 55%, transparent); border-radius: 0; }
  li.on { background: var(--softer); }
  li.on span { color: var(--bright); font-weight: 600; }
  li.off .pickit { opacity: 0.45; }
  li.taken { opacity: 0.4; }
  li.into { box-shadow: inset 0 0 0 2px var(--mark); }
  li.front::before, li.behind::before { content: ""; position: absolute; left: var(--in); right: 0.25rem; height: 2px; border-radius: 2px; background: var(--mark); top: -1px; z-index: 2; }
  li.behind::before { top: auto; bottom: -1px; }
  .moving, .moving * { cursor: grabbing !important; }
  .fold { position: absolute; left: calc(var(--in) - 0.1875rem); border: 0; background: none; width: 1.125rem; height: 2.125rem; padding: 0; z-index: 1; color: var(--muted); }
  .fold :global(svg) { width: 0.875rem; height: 0.875rem; display: block; margin: auto; transition: transform 0.15s; }
  .fold.shut :global(svg) { transform: rotate(-90deg); }
  .pickit { display: flex; align-items: center; gap: 0.5rem; flex: 1; min-width: 0; height: 100%; border: 0; background: none; padding: 0; text-align: left; }
  .made span { color: var(--part) !important; }
  span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; flex: 1; }
  i { width: 0.4375rem; height: 0.4375rem; border-radius: 50%; background: var(--accent); box-shadow: 0 0 0 0.1875rem var(--glow); margin-right: 0.625rem; flex: none; animation: alive 2.6s ease-in-out infinite; }
  @keyframes alive { 50% { transform: scale(0.6); } }
  .acts { display: flex; padding-right: 0.25rem; }
  .acts button { border: 0; background: none; width: 0; height: 1.75rem; padding: 0; overflow: hidden; border-radius: 0.5rem; color: var(--muted); display: grid; place-items: center; }
  .acts button.stay, li:hover .acts button, .acts:focus-within button { width: 1.5rem; }
  .acts button:hover { color: var(--bright); background: var(--softer); }
  li.on .acts button:hover { background: var(--dialog); }
  .acts .stay { color: var(--bright); }
  .acts :global(svg) { width: 1rem; height: 1rem; }
  @media (hover: none) { .acts button { width: 1.625rem; } }
  li input { width: 100%; border: 0; border-radius: 0.5rem; padding: 0.3125rem 0.5rem; margin-right: 0.375rem; background: var(--field); color: var(--bright); }
  .hint { padding: 2px 0.75rem 0.75rem 0.375rem; }
</style>
