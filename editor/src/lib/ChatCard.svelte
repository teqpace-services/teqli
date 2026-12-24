<script lang="ts">
  import type { TeqliPlayer } from "../../../bindings/web/player.js";
  import "../../../bindings/web/player.js";
  import { chat } from "./chat.svelte";
  import { height, widen } from "./claude";
  import { editor } from "./editor.svelte";
  import Icon from "./Icon.svelte";

  /** In the conversation: the design, alive, and the way into the editor. */
  let player = $state<TeqliPlayer>(), size = $state.raw({ width: 1, height: 1 });
  $effect(() => { void chat.came; const p = player; if (p) p.load(editor.file(), editor.at).then(() => { size = p.size ?? editor.doc.board; }).catch(() => {}); });
  $effect(() => height(480));
  const edit = () => widen().then((ok) => { if (!ok) editor.say("Claude couldn't open it beside the chat. Make the window wider and try again."); }, (e) => editor.say(e.message));
</script>

<div class="card">
  <div class="show"><teqli-player bind:this={player} style:aspect-ratio="{size.width} / {size.height}"></teqli-player></div>
  <div class="foot"><span><b>{editor.doc.name || "Untitled"}</b><small>{editor.message || `${size.width} × ${size.height}`}</small></span><button class="btn main edit" onclick={edit}><Icon name="pen" />Edit</button></div>
</div>

<style>
  .card { height: 100%; display: flex; flex-direction: column; background: var(--ground); } .show { flex: 1; min-height: 0; display: grid; place-items: center; padding: 1rem; background: var(--stage); } teqli-player { display: block; height: 100%; max-width: 100%; }
  .edit { flex: none; display: inline-flex; align-items: center; gap: 0.5rem; padding-inline: 1rem; }
  .foot { display: flex; align-items: center; justify-content: space-between; gap: 1rem; padding: 0.75rem 1rem; } span { display: grid; min-width: 0; } b { color: var(--bright); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } small { color: var(--muted); }
</style>
