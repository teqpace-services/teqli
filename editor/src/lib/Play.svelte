<script lang="ts">
  import { onMount } from "svelte";
  import type { TeqliPlayer } from "../../../bindings/web/player.js";
  import { editor } from "./editor.svelte";
  import { clone } from "./model";

  let player: TeqliPlayer;
  let log = $state<{ id: number; text: string }[]>([]);
  let count = 0;
  const doc = clone(editor.doc); // play a copy: nothing here can change the design
  const inputs = $state(Object.fromEntries((doc.inputs ?? []).map((i) => [i.id, i.default ?? (i.type === "number" ? 0 : false)])));

  onMount(() => {
    const heard = (e: Event) => {
      const { node, event } = (e as CustomEvent<{ node: string; event: string }>).detail;
      const name = doc.nodes?.find((n) => n.id === node)?.name ?? node;
      log = [{ id: ++count, text: `${name}: ${event}` }, ...log].slice(0, 5);
    };
    player.addEventListener("teqli", heard);
    player.load(doc).catch((e) => { editor.playing = false; editor.say(String(e.message ?? e)); });
    return () => player.removeEventListener("teqli", heard);
  });

  function set(id: string, v: boolean | number) {
    inputs[id] = v;
    player.setInput(id, v);
  }
</script>

<div class="play">
  <div class="fit">
    <teqli-player bind:this={player} style:aspect-ratio="{doc.board.width} / {doc.board.height}" style:--w="{doc.board.width}px" style:--r={doc.board.width / doc.board.height}></teqli-player>
  </div>
  <div class="bar">
    {#each doc.inputs ?? [] as i (i.id)}
      {#if i.type === "boolean"}<label><input type="checkbox" checked={!!inputs[i.id]} onchange={(e) => set(i.id, e.currentTarget.checked)} /> {i.id}</label>
      {:else if i.type === "number"}<label>{i.id} <input class="n" type="number" value={inputs[i.id]} oninput={(e) => set(i.id, e.currentTarget.valueAsNumber || 0)} /></label>
      {:else}<button class="btn" onclick={() => player.scene?.setInput(i.id, true) && player.wake()}>{i.id}</button>{/if}
    {/each}
    <div class="log" role="log" aria-label="Events sent to the app">
      {#if log.length}{#each log as l (l.id)}<span>{l.text}</span>{/each}
      {:else}<span class="quiet">Live. Move the pointer, press things.</span>{/if}
    </div>
  </div>
</div>

<style>
  .play { position: absolute; inset: 0; display: flex; flex-direction: column; }
  .fit { flex: 1; min-height: 0; display: grid; place-items: center; padding: 24px; container-type: size; }
  teqli-player { width: min(100cqw, calc(100cqh * var(--r)), calc(var(--w) * 2)); box-shadow: 0 30px 70px -30px rgb(0 8 18 / 0.7); }
  .bar { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 18px; min-height: 54px; padding: 10px 20px; margin: 0 14px 14px; border-radius: 20px; background: var(--panel); }
  label { display: flex; align-items: center; gap: 6px; }
  .n { width: 70px; border: 0; border-radius: 10px; background: var(--field); box-shadow: inset 0 0 0 1px var(--field-line); padding: 6px 10px; }
  .log { display: flex; gap: 12px; overflow: hidden; white-space: nowrap; }
  .log span + span { opacity: 0.5; }
  .quiet { color: var(--muted); }
</style>
