<script lang="ts">
  import { readHex } from "./colours";
  import { editor, type Picking } from "./editor.svelte";
  import Icon from "./Icon.svelte";
  import type { Entry } from "./menus";
  import { uid } from "./model";

  /** `prop` is the look property, when the colour can follow a shared value. `bare` leaves out the label, where a title already says it. `solid` can't be see-through. */
  interface Props { label: string; prop?: string; value?: string; optional?: boolean; bare?: boolean; solid?: boolean; start?: string; kinds?: Picking["kinds"]; set: (v: string | undefined) => void }
  let { label, prop, value, optional = false, bare = false, solid = false, start = "#011B33", kinds, set }: Props = $props();

  function typed(e: Event & { currentTarget: HTMLInputElement }) {
    const c = readHex(e.currentTarget.value);
    if (c) set(c); else e.currentTarget.value = value ?? "";
  }
  const tokens = $derived(prop ? (editor.doc.tokens ?? []).filter((t) => t.type === "color") : []);
  const follows = $derived(prop ? editor.following(prop) : undefined);
  const followed = $derived(tokens.find((t) => t.id === follows));

  function open(e: MouseEvent & { currentTarget: HTMLElement }) {
    const r = e.currentTarget.getBoundingClientRect(), left = r.left > innerWidth / 2;
    editor.picking = { label, x: left ? r.left - 300 : r.right + 12, y: r.top - 60, value: () => value, set: (v) => set(v), solid, kinds };
  }
  function menu(e: MouseEvent) {
    if (!value) return;
    e.preventDefault(); e.stopPropagation();
    const c = value, users = (editor.doc.nodes ?? []).filter((n) => [n.look.fill, n.look.stroke, n.look.textColor].includes(c)).map((n) => n.id);
    const items: Entry[][] = [
      [{ name: `Copy ${c}`, icon: "copy", colour: c, run: () => navigator.clipboard?.writeText(c).then(() => editor.say(`${c} copied.`), () => editor.say("This browser wouldn't copy it.")) },
        { name: "Paste a colour", icon: "paste", run: async () => { const v = readHex((await navigator.clipboard?.readText().catch(() => "")) ?? ""); if (v) set(v); else editor.say("Copy a colour code first, like #FF7A5C."); } }],
      [...(prop && !follows ? [{ name: "Make it a shared colour", icon: "follow" as const, run: () => {
        const id = uid("t");
        editor.change((d) => { d.tokens ??= []; d.tokens.push({ id, type: "color", name: `Colour ${d.tokens.filter((t) => t.type === "color").length + 1}`, value: c }); });
        editor.follow(prop!, id); editor.say("Shared. Anything can follow it now, and change with it.");
      } }] : []),
        ...(prop && follows ? [{ name: "Stop following the shared colour", icon: "detach" as const, run: () => editor.follow(prop!, "") }] : []),
        ...(users.length ? [{ name: users.length === 1 ? "Select what uses it" : `Select the ${users.length} that use it`, icon: "select" as const, run: () => { editor.inside = ""; editor.select(users); } }] : [])],
    ];
    editor.menuAt = { x: e.clientX, y: e.clientY, under: [], items };
  }
</script>

<div class="row colour" role="group" aria-label={label} oncontextmenu={menu}>
  {#if !bare}<span class="name">{label}</span>{/if}
  {#if value || !optional}
    <div class="field">
      <button class="swatch" aria-label="{label} colour" title="Choose a colour" style:--c={value ?? "#000000"} onclick={open}></button>
      <input aria-label="{label} hex code" value={value ?? ""} onchange={typed} spellcheck="false" />
      {#if followed}<em title="Follows a shared colour">{followed.name}</em>{/if}
    </div>
    {#if tokens.length}
      <span class="follow" class:on={!!follows} title={followed ? `Follows ${followed.name}` : "Follow a shared colour"}><Icon name="follow" />
        <select aria-label="{label} follows" value={follows ?? ""} onchange={(e) => editor.follow(prop!, e.currentTarget.value)}>
          <option value="">Nothing</option>{#each tokens as t (t.id)}<option value={t.id}>{t.name}</option>{/each}
        </select></span>
    {/if}
    {#if optional}<button class="tiny" aria-label="Remove {label.toLowerCase()}" title="Remove {label.toLowerCase()}" onclick={() => set(undefined)}><Icon name="minus" /></button>{/if}
  {:else}
    <button class="btn" onclick={() => set(start)}>Add {label.toLowerCase()}</button>
  {/if}
</div>

<style>
  .colour { gap: 4px; }
  .name { width: 84px; flex: none; }
  .field { flex: 1; padding: 0 5px; }
  .swatch { flex: none; width: 24px; height: 24px; padding: 0; border: 0; border-radius: 8px; box-shadow: inset 0 0 0 1px rgb(128 110 140 / 0.5); background: linear-gradient(var(--c), var(--c)), repeating-conic-gradient(#bbb 0 25%, #fff 0 50%) 0 0 / 10px 10px; transition: transform 0.15s; }
  .swatch:hover { transform: scale(1.1); }
  em { font-style: normal; font-size: 12px; font-weight: 600; color: var(--part); background: var(--softer); border-radius: 99px; padding: 3px 10px; max-width: 92px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .follow { position: relative; flex: none; width: 30px; height: 30px; display: grid; place-items: center; border-radius: 9px; color: var(--muted); }
  .follow:hover, .follow:focus-within { background: var(--soft); color: var(--bright); }
  .follow.on { color: var(--part); background: var(--soft); }
  .follow :global(svg) { width: 17px; height: 17px; }
  .follow select { position: absolute; inset: 0; opacity: 0; width: 100%; padding: 0 !important; }
</style>
