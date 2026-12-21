<script lang="ts">
  import { asSheet, type Saved, TEQLI, wear } from "./style";
  import { settle } from "./compose";
  import { editor } from "./editor.svelte";
  import type { Doc } from "./model";
  import { pins } from "./pins.svelte";
  import { build, type Size, SIZES, type Template } from "./templates";
  import { thumb } from "./thumb";

  interface Props { t: Template; size?: Size | ""; dressed?: Saved | true | null; tall?: number; use: (doc: Doc) => void }
  const { t, size = "", dressed = null, tall = 148, use }: Props = $props();
  const s = $derived(SIZES[size || t.size]);
  const make = async () => { const doc = await build(t, size || t.size); if (dressed) { const sheet = dressed === true ? { style: TEQLI, tokens: [] } : asSheet(dressed); wear(doc, { ...sheet, style: { ...sheet.style, dark: false } }); if (dressed !== true && dressed.fonts?.length) doc.fonts = dressed.fonts; settle(doc); } return doc; };
  const attempt = async (job: (doc: Doc) => void) => { try { job(await make()); } catch { editor.say("That template couldn't be made. Check your connection."); } };
  function menu(e: MouseEvent) {
    e.preventDefault(); e.stopPropagation();
    editor.menuAt = { x: e.clientX, y: e.clientY, under: [], items: [
      [{ name: "Open as a new design", icon: "file", run: () => attempt(use) }, ...(editor.choosing ? [] : [{ name: "Add to this design", icon: "plus" as const, run: () => attempt((doc) => editor.addDoc(doc, t.name)) }, { name: "Add as a new screen", icon: "phone" as const, run: () => attempt((doc) => editor.addAsScreen(doc, t.name)) }])],
      [{ name: pins.has(t.id) ? "Don't keep at the top" : "Keep at the top", icon: "up", run: () => pins.turn(t.id) }],
    ] };
  }
</script>

<button class="card" onclick={() => attempt(use)} oncontextmenu={menu}>
  <span class="frame" style:height="{tall / 16}rem"><img alt="" use:thumb={{ key: `${t.id}${size}${dressed ? (dressed === true ? "teqli" : `${dressed.id}${dressed.made}`) : ""}`, make }} style:aspect-ratio="{s[1]} / {s[2]}" style:max-height="{(tall - 20) / 16}rem" style:height={s[2] >= s[1] ? `${(tall - 20) / 16}rem` : undefined} style:width={s[2] < s[1] ? "100%" : undefined} /></span>
  <b>{t.name}</b><small>{s[0]}</small>
</button>

<style>
  .card { border: 0; background: none; padding: 0; text-align: left; display: grid; min-width: 0; border-radius: 1.125rem; align-content: start; }
  .frame { display: grid; place-items: center; background: var(--soft); border-radius: 1.125rem; padding: 0.625rem; margin-bottom: 0.4375rem; overflow: hidden; transition: background 0.2s, box-shadow 0.2s; }
  .card:hover .frame { background: var(--softer); box-shadow: 0 0 0 2px var(--accent); }
  img { display: block; max-width: 100%; object-fit: contain; border-radius: 0.3125rem; transition: transform 0.35s cubic-bezier(0.2, 1.6, 0.4, 1); }
  .card:hover img { transform: scale(1.05) rotate(-0.6deg); }
  b { font-size: 0.875rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; padding-left: 2px; }
  small { color: var(--muted); font-size: 0.7812rem; padding-left: 2px; }
</style>
