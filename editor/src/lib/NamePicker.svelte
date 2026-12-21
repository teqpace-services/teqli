<script lang="ts">
  import { onMount } from "svelte";
  import { editor } from "./editor.svelte";
  import Icon from "./Icon.svelte";
  import { clone, type Doc, type Token } from "./model";
  import { panels } from "./panels.svelte";
  import { adopt, circles, findNames, shownName, tell, usual } from "./style";

  /** Names something can follow: type a few letters, press Return. Opened by `/` in a field. */
  const f = editor.follower!;
  // A design without a style gets one only when a name is chosen.
  const doc = (() => { if (f.tokens || editor.doc.style) return null; const d = { ...clone($state.snapshot(editor.doc) as Doc), nodes: [] } as Doc; adopt(d, usual.now?.style); return d; })();
  const tokens = f.tokens ?? doc?.tokens ?? editor.doc.tokens ?? [], style = f.style ?? doc?.style ?? editor.doc.style;
  const by = new Map(tokens.map((t) => [t.id, t]));
  let typed = $state(f.typed ?? ""), at = $state(0), naming = $state(false), name = $state(""), field = $state<HTMLInputElement>(), list = $state<HTMLElement>();
  const groups = $derived(findNames(tokens, f.prop, typed, style).map(([g, l]) => [g, l.filter((t) => t.id !== f.not && (!f.not || !circles(tokens, f.not, t.id))).slice(0, typed ? 40 : g === "Palette" ? 12 : 30)] as [string, Token[]]).filter(([, l]) => l.length));
  const flat = $derived(groups.flatMap(([, l]) => l));
  const words = $derived(typed.replace(/^\//, "").split(/[\s/]+/).filter(Boolean));
  /** The name with what was typed marked. */
  const marked = (n: string) => { const w = words.find((x) => n.toLowerCase().includes(x.toLowerCase())); if (!w) return [n, "", ""]; const i = n.toLowerCase().indexOf(w.toLowerCase()); return [n.slice(0, i), n.slice(i, i + w.length), n.slice(i + w.length)]; };
  const kind = { words: "letters only", shadow: "shadows only" }[f.prop] ?? (["fill", "stroke", "textColor", "background"].includes(f.prop) || f.prop.endsWith(".fill") || f.prop.endsWith(".stroke") || f.prop.endsWith(".textColor") ? "colours only" : "numbers only");
  function close() { editor.follower = null; f.back?.focus(); }
  function take(id: string) { f.pick(id); close(); }
  function keys(e: KeyboardEvent) {
    e.stopPropagation();
    if (e.key === "Escape") { e.preventDefault(); close(); }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); at = (at + (e.key === "ArrowDown" ? 1 : -1) + flat.length) % Math.max(1, flat.length); list?.querySelectorAll("[role=option]")[at]?.scrollIntoView({ block: "nearest" }); }
    if (e.key === "Enter" && flat[at]) { e.preventDefault(); take(flat[at].id); }
  }
  onMount(() => { field?.focus(); });
  const left = panels.phone ? 8 : Math.max(8, Math.min(f.x, innerWidth - 348)), top = Math.max(8, Math.min(f.y, innerHeight - 440));
</script>

<svelte:window onpointerdown={(e) => { if (!(e.target as Element).closest(".names")) close(); }} />
<div class="names" role="dialog" aria-label="Names {f.label} can follow" style:left="{left}px" style:top="{top}px">
  {#if naming}
    <form onsubmit={(e) => { e.preventDefault(); e.stopPropagation(); if (name.trim()) { editor.nameValue(f.prop, name.trim(), f.value!); close(); } }}>
      <label class="find"><!-- svelte-ignore a11y_autofocus --><input autofocus aria-label="Name" placeholder="Brand / Sky" bind:value={name} onkeydown={(e) => { e.stopPropagation(); if (e.key === "Escape") close(); }} /></label>
      <p class="hint">Use / to put it in a group: Brand / Sky.</p><button class="btn main" disabled={!name.trim()}>Give it this name</button>
    </form>
  {:else}
    <label class="find"><Icon name="search" /><input bind:this={field} aria-label="Find a name" placeholder="Type a name" bind:value={typed} oninput={() => (at = 0)} onkeydown={keys} role="combobox" aria-expanded="true" aria-controls="names-list" aria-activedescendant={flat[at] && `name-${flat[at].id}`} autocomplete="off" spellcheck="false" /><small>{kind}</small></label>
    <div class="list" id="names-list" role="listbox" aria-label="Names" bind:this={list}>
      {#each groups as [group, l]}<p>{group}</p>
        {#each l as t (t.id)}{@const i = flat.indexOf(t)}{@const [a, b, c] = marked(shownName(t.name.replace(/^(Palette|Elements)\//, "")))}
          <!-- svelte-ignore a11y_click_events_have_key_events --><div role="option" id="name-{t.id}" tabindex="-1" aria-selected={i === at} class:now={t.id === f.now} onpointermove={() => (at = i)} onclick={() => take(t.id)}>
            {#if t.type === "color"}<i style:background={String(t.value)}></i>{:else if t.type === "words"}<Icon name="text" />{:else}<Icon name={t.type === "shadow" ? "shadow" : "ruler"} />{/if}
            <span>{a}<mark>{b}</mark>{c}</span><small>{t.of ? `is ${shownName(by.get(t.of)?.name.replace(/^Palette\//, "") ?? "")}` : tell(t)}</small></div>{/each}
      {:else}<p class="none">No name has that in it.</p>{/each}
    </div>
    <footer>{#if f.value !== undefined && !f.tokens}<button class="btn" onclick={() => (naming = true)}><Icon name="plus" />Name this {f.prop === "words" ? "style" : f.prop === "shadow" ? "shadow" : typeof f.value === "number" ? "number" : "colour"}</button>{/if}{#if f.now}<button class="btn" onclick={() => take("")}><Icon name="detach" />Let go</button>{/if}{#if !panels.phone}<small>Return uses it</small>{/if}</footer>
  {/if}
</div>

<style>
  .names { position: fixed; z-index: 45; width: 21.25rem; background: var(--dialog); border-radius: 1.25rem; padding: 0.5rem; box-shadow: 0 0 0 1px var(--line), var(--shadow); animation: in 0.14s ease-out; } @keyframes in { from { opacity: 0; transform: translateY(-0.3125rem); } }
  .find { display: flex; align-items: center; gap: 0.5rem; background: var(--field); border-radius: 0.8125rem; padding: 0 0.75rem; min-height: 2.625rem; box-shadow: inset 0 0 0 2px var(--accent); } .find input { flex: 1; min-width: 0; border: 0; background: none; color: var(--bright); outline: none; } small { color: var(--muted); font-size: 0.7812rem; } .find :global(svg) { width: 1.0625rem; color: var(--muted); }
  .list { max-height: 18.75rem; overflow: auto; padding: 0.25rem 0; } p { margin: 0.5rem 0.625rem 0.25rem; color: var(--muted); font-size: 0.7812rem; } .none { padding: 0.875rem 0; }
  [role="option"] { display: flex; align-items: center; gap: 0.6875rem; padding: 0.4375rem 0.625rem; border-radius: 0.75rem; cursor: pointer; color: var(--bright); min-width: 0; } [role="option"][aria-selected="true"] { background: var(--softer); } [role="option"] i { width: 1.3125rem; height: 1.3125rem; flex: none; border-radius: 0.4375rem; box-shadow: inset 0 0 0 1px rgb(128 128 128 / 0.45); } [role="option"] :global(svg) { width: 1.1875rem; flex: none; color: var(--steel); } [role="option"] span { flex: 1; white-space: nowrap; } [role="option"] small { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .now span { font-weight: 700; } mark { background: none; color: var(--link); font-weight: 700; }
  footer { display: flex; align-items: center; gap: 0.375rem; border-top: 1px solid var(--line); padding: 0.5rem 0.25rem 2px; } footer small { margin-left: auto; white-space: nowrap; padding-right: 0.375rem; } .btn { display: inline-flex; align-items: center; gap: 0.375rem; } .btn :global(svg) { width: 1rem; } form { display: grid; gap: 0.5rem; } .hint { margin: 0 0.375rem !important; }
  @media (max-width: 860px) { .names { left: 0.5rem !important; right: 0.5rem; top: auto !important; bottom: 0.5rem; width: auto; } [role="option"], .btn { min-height: 2.75rem; } }
</style>
