<script lang="ts">
  import { readHex } from "./colours";
  import { editor, type Picking } from "./editor.svelte";
  import Icon from "./Icon.svelte";
  import type { Entry } from "./menus";
  import { shownName } from "./style";

  /** `prop` is the look property, when the colour can follow a shared value. `bare` leaves out the label, where a title already says it. `solid` can't be see-through. */
  interface Props { label: string; prop?: string; value?: string; optional?: boolean; bare?: boolean; solid?: boolean; start?: string; kinds?: Picking["kinds"]; set: (v: string | undefined) => void }
  let { label, prop, value, optional = false, bare = false, solid = false, start = "#011B33", kinds, set }: Props = $props();

  function typed(e: Event & { currentTarget: HTMLInputElement }) {
    const c = readHex(e.currentTarget.value);
    if (c) set(c); else e.currentTarget.value = value ?? "";
  }
  const follows = $derived(prop ? editor.following(prop) : undefined);
  const followed = $derived(follows ? editor.doc.tokens?.find((t) => t.id === follows) : undefined);
  let whole = $state<HTMLElement>();
  /** The list of names. Typing / in the field opens it too. */
  function names(typed = "", back?: HTMLElement) {
    const r = whole!.getBoundingClientRect();
    editor.follower = { label: label.toLowerCase(), prop: prop!, x: r.right - 340, y: r.bottom + 6, typed, value: value ?? start, now: follows, back, pick: (id) => editor.follow(prop!, id) };
  }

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
      [...(prop ? [{ name: follows ? "Follow another name…" : "Follow a name…", icon: "follow" as const, keys: "/", run: () => names() }] : []),
        ...(prop && follows ? [{ name: "Let go of the name", icon: "detach" as const, run: () => editor.follow(prop!, "") }] : []),
        ...(users.length ? [{ name: users.length === 1 ? "Select what uses it" : `Select the ${users.length} that use it`, icon: "select" as const, run: () => { editor.inside = ""; editor.select(users); } }] : [])],
    ];
    editor.menuAt = { x: e.clientX, y: e.clientY, under: [], items };
  }
</script>

<div class="row colour" role="group" aria-label={label} oncontextmenu={menu} bind:this={whole}>
  {#if !bare}<span class="name">{label}</span>{/if}
  {#if value || !optional}
    <div class="field">
      <button class="swatch" aria-label="{label} colour" title="Choose a colour" style:--c={value ?? "#000000"} onclick={open}></button>
      {#if followed}<button class="chip" aria-label="{label}: follows {shownName(followed.name)}" title="Follows {shownName(followed.name)}. Press to follow another" onclick={(e) => names("", e.currentTarget)}>{shownName(followed.name.replace(/^(Palette|From before)\//, ""))}</button>
      {:else}<input aria-label="{label} hex code" value={value ?? ""} onchange={typed} spellcheck="false" onkeydown={(e) => { if (e.key === "/" && prop) { e.preventDefault(); names("", e.currentTarget); } }} />{/if}
    </div>
    {#if followed}<button class="tiny" aria-label="{label}: let go of {shownName(followed.name)}" title="Let go, and keep this colour" onclick={() => editor.follow(prop!, "")}><Icon name="detach" /></button>
    {:else if prop}<button class="tiny" aria-label="{label}: follow a name" title="Follow a name ( / )" onclick={(e) => names("", e.currentTarget)}><Icon name="follow" /></button>{/if}
    {#if optional}<button class="tiny" aria-label="Remove {label.toLowerCase()}" title="Remove {label.toLowerCase()}" onclick={() => set(undefined)}><Icon name="minus" /></button>{/if}
  {:else}
    <button class="btn" onclick={() => set(start)}>Add {label.toLowerCase()}</button>
  {/if}
</div>

<style>
  .colour { gap: 0.25rem; }
  .name { width: 5.25rem; flex: none; }
  .field { flex: 1; padding: 0 0.3125rem; }
  .swatch { flex: none; width: 1.5rem; height: 1.5rem; padding: 0; border: 0; border-radius: 0.5rem; box-shadow: inset 0 0 0 1px rgb(128 110 140 / 0.5); background: linear-gradient(var(--c), var(--c)), repeating-conic-gradient(#bbb 0 25%, #fff 0 50%) 0 0 / 0.625rem 0.625rem; transition: transform 0.15s; }
  .swatch:hover { transform: scale(1.1); }
  .chip { flex: 0 1 auto; min-width: 0; border: 0; border-radius: 0.5rem; background: var(--softer); color: var(--part); font-weight: 600; font-size: 0.8125rem; padding: 0.25rem 0.5625rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
</style>
