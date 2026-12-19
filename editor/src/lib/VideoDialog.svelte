<script lang="ts">
  import Dialog from "./Dialog.svelte";
  import { editor } from "./editor.svelte";
  import { keepFile, theRenderer } from "./files";
  import { clone } from "./model";
  import type { Film } from "./video";

  const { close }: { close: () => void } = $props();
  const board = editor.doc.board, lines = editor.doc.timelines ?? [];
  let kind = $state<Film | "lottie" | "json">("mp4"), width = $state(Math.min(1920, board.width)), fps = $state(30), what = $state(""), visitor = $state(!!editor.doc.nodes?.some((n) => n.behavior));
  let seconds = $state(Math.min(30, Math.max(3, Math.ceil(Math.max(0, ...lines.filter((t) => t.autoplay).map((t) => t.duration)) + 1))));
  let done = $state(-1);
  const lottie = $derived(kind === "lottie" || kind === "json");
  let stop: AbortController;
  const WIDTHS = [...new Set([480, 720, 1080, 1920, board.width])].filter((w) => w <= Math.max(1080, board.width)).sort((a, b) => a - b);

  async function make() {
    done = 0; stop = new AbortController();
    try {
      if (kind === "lottie" || kind === "json") {
        const [{ toLottie, dotLottie }, { loadTeqli }, r] = await Promise.all([import("../../../bindings/render/lottie.js"), import("../../../bindings/web/teqli.js"), theRenderer(editor.doc)]);
        const doc = clone(editor.doc), scene = (await loadTeqli()).load(JSON.stringify(doc));
        try {
          const { animation, lost } = toLottie(doc, scene, r, { seconds: Math.min(60, Math.max(0.2, seconds)), fps, timeline: what || undefined });
          await keepFile(doc, kind === "json" ? "lottie.json" : "lottie", kind === "json" ? new Blob([JSON.stringify(animation)], { type: "application/json" }) : new Blob([dotLottie(animation) as BlobPart], { type: "application/zip" }));
          if (lost.length) editor.say(`Saved. Lottie can't show: ${lost.join(", ")}.`);
        } finally { scene.free(); }
        return close();
      }
      const { film } = await import("./video");
      const blob = await film(clone(editor.doc), { kind, seconds: Math.min(60, Math.max(0.2, seconds)), fps: kind === "gif" ? Math.min(25, fps) : fps, width, timeline: what || undefined, visitor }, (k) => (done = k), stop.signal);
      await keepFile(editor.doc, kind, blob);
      close();
    } catch (e) {
      if ((e as Error).name !== "AbortError") editor.say(e instanceof Error ? e.message : String(e));
      done = -1;
    }
  }
</script>

<Dialog title="Save a video or animation" close={() => { stop?.abort(); close(); }}>
  <fieldset disabled={done >= 0}>
    <label class="field"><span>Kind</span><select aria-label="Video kind" bind:value={kind}><option value="mp4">MP4, for WhatsApp and social media</option><option value="webm">WebM, for web pages</option><option value="gif">GIF, plays by itself anywhere</option><option value="lottie">.lottie, for apps and sites that use Lottie</option><option value="json">Lottie JSON, the older kind</option></select></label>
    <label class="field"><span>Shows</span><select aria-label="What the video shows" value={what} onchange={(e) => { what = e.currentTarget.value; const t = lines.find((l) => l.id === what); if (t) seconds = t.duration; }}>
      <option value="">The design, alive</option>{#each lines as t}<option value={t.id}>Only the timeline "{t.id}"</option>{/each}</select></label>
    <label class="field"><span>Seconds</span><input type="number" aria-label="Seconds" min="0.2" max="60" step="0.1" bind:value={seconds} /></label>
    {#if !lottie}<label class="field"><span>Width</span><select aria-label="Video width" bind:value={width}>{#each WIDTHS as w}<option value={w}>{w} × {Math.round((w * board.height) / board.width)}</option>{/each}</select></label>{/if}
    <label class="field"><span>Speed</span><select aria-label="Frames a second" bind:value={fps}><option value={25}>25 frames a second</option><option value={30}>30 frames a second</option><option value={60}>60 frames a second</option></select></label>
    {#if !what && !lottie}<label class="tick"><input type="checkbox" bind:checked={visitor} /> Show a pointer that comes by and presses</label>{/if}
  </fieldset>
  {#if done >= 0}
    <progress value={done} aria-label="Making the video"></progress>
    <button class="btn" onclick={() => stop.abort()}>Stop</button>
  {:else}<button class="btn main" onclick={make}>{lottie ? "Make the file" : "Make the video"}</button>{/if}
  {#if lottie}<p class="hint">Plays one take of the design. To keep it alive, so it answers to people, use the .teq file with a Teqli player.</p>{/if}
  {#if kind === "gif"}<p class="hint">GIFs have 256 colours and get large. Keep them short and small.</p>{/if}
</Dialog>

<style>
  fieldset { border: 0; padding: 0; margin: 0 0 14px; display: grid; gap: 8px; }
  .tick { display: flex; gap: 8px; align-items: center; }
  progress { width: 100%; margin-bottom: 10px; accent-color: var(--red); }
</style>
