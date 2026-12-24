<script lang="ts">
  import App from "./App.svelte";
  import { chat } from "./lib/chat.svelte";
  import ChatCard from "./lib/ChatCard.svelte";
  import { height } from "./lib/claude";

  chat.start();
  // A chat that can't put it beside the conversation gets the whole editor in it.
  $effect(() => { if (chat.ready && !chat.small && chat.host.displayMode !== "fullscreen") height(680); else if (!chat.ready) height(120); });
</script>

{#if chat.failed}<p role="alert">{chat.failed}</p>
{:else if !chat.ready}<p role="status">Opening the design…</p>
{:else if chat.small}<ChatCard />
{:else}<App />{/if}

<style>p { margin: 0; height: 100%; display: grid; place-items: center; padding: 1.5rem; text-align: center; color: var(--muted); font-weight: 600; background: var(--ground); }</style>
