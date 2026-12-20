// The design as a film: MP4, WebM or GIF, drawn frame by frame so it never stutters.
import { documentSvg } from "../../../bindings/web/player.js";
import { loadTeqli, type TeqliScene } from "../../../bindings/web/teqli.js";
import { boxOf, type Doc } from "./model";

export type Film = "mp4" | "webm" | "gif";
export interface FilmOptions {
  kind: Film; seconds: number; fps: number; width: number;
  /** Only this timeline, instead of the design living its life. */
  timeline?: string;
  /** Someone comes by with a pointer, presses, and leaves. */
  visitor?: boolean;
}

/** Where a visitor's pointer is at a moment, and when it presses. It calls on whatever is alive. */
export function visit(doc: Doc, seconds: number) {
  const { width: w, height: h } = doc.board, alive = (doc.nodes ?? []).filter((n) => n.behavior), goal = alive.find((n) => n.behavior!.rules?.some((r) => "press" in (r.when ?? {}))) ?? alive[0];
  const b = goal ? boxOf(goal) : { x: w / 2, y: h / 2, width: 0, height: 0 }, to = [b.x + b.width / 2, b.y + b.height / 2];
  const out = [w * 1.04, h * 0.96], near = [to[0] + (out[0] - to[0]) * 0.35, to[1] + (out[1] - to[1]) * 0.12];
  const stops: [number, number[]][] = [[0.12, out], [0.3, near], [0.42, near], [0.54, to], [0.68, to], [0.9, out]];
  return {
    press: 0.58 * seconds,
    at(t: number) {
      const k = t / seconds, i = stops.findIndex(([s]) => s > k);
      if (i === 0 || i < 0) return { x: out[0], y: out[1], here: false };
      const [a, from] = stops[i - 1], [z, dest] = stops[i], p = (k - a) / (z - a), e = p * p * (3 - 2 * p);
      return { x: from[0] + (dest[0] - from[0]) * e, y: from[1] + (dest[1] - from[1]) * e, here: true };
    },
  };
}

const CURSOR = new Path2D("M0 0L0 17.5L4.6 13.4L7.6 20.2L10.6 18.9L7.7 12.2L13.6 11.8Z");

/** Make the film. `progress` hears from 0 to 1; `stop` ends it early. */
export async function film(doc: Doc, o: FilmOptions, progress: (k: number) => void = () => {}, stop?: AbortSignal): Promise<Blob> {
  const engine = await loadTeqli(), scene = engine.load(JSON.stringify(doc));
  try { return await shoot(doc, scene, o, progress, stop); } finally { scene.free(); }
}

async function shoot(doc: Doc, scene: TeqliScene, o: FilmOptions, progress: (k: number) => void, stop?: AbortSignal): Promise<Blob> {
  const { width: w, height: h } = doc.board, even = (v: number) => (o.kind === "gif" ? Math.round(v) : Math.round(v / 2) * 2);
  const canvas = document.createElement("canvas");
  canvas.width = even(o.width); canvas.height = even((o.width * h) / w);
  const pen = canvas.getContext("2d", { willReadFrequently: o.kind === "gif" })!, k = canvas.width / w;
  const total = Math.max(1, Math.round(o.seconds * o.fps)), someone = o.visitor && !o.timeline ? visit(doc, o.seconds) : null;
  let steps = 0, pressed = false, lifted = false;

  /** Draw frame i. The engine runs at 120 steps a second whatever the film's speed. */
  const draw = async (i: number) => {
    const t = i / o.fps;
    if (o.timeline) scene.seek(o.timeline, t);
    const hand = someone?.at(t);
    if (!o.timeline) {
      if (someone && hand) {
        scene.setPointer(hand.x, hand.y, hand.here);
        if (!pressed && t >= someone.press) { scene.pointerDown(hand.x, hand.y); pressed = true; }
        else if (pressed && !lifted && t >= someone.press + 0.15) { scene.pointerUp(hand.x, hand.y); lifted = true; }
      }
      const until = Math.round(t * 120);
      if (until > steps) scene.advance(until - steps);
      steps = until;
      scene.events();
    }
    const img = new Image();
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(documentSvg(doc, scene))}`;
    await img.decode();
    if (o.kind !== "webm" || doc.board.background) { pen.fillStyle = "#FFFFFF"; pen.fillRect(0, 0, canvas.width, canvas.height); }
    else pen.clearRect(0, 0, canvas.width, canvas.height);
    pen.drawImage(img, 0, 0, canvas.width, canvas.height);
    if (hand?.here) {
      const s = (Math.max(w, h) / 620) * k * (pressed && t - someone!.press < 0.15 ? 0.85 : 1);
      pen.save(); pen.translate(hand.x * k, hand.y * k); pen.scale(s, s);
      pen.fillStyle = "#111"; pen.strokeStyle = "#fff"; pen.lineWidth = 1.6; pen.lineJoin = "round"; pen.fill(CURSOR); pen.stroke(CURSOR); pen.restore();
    }
    progress((i + 1) / total);
    if (stop?.aborted) throw new DOMException("Stopped", "AbortError");
  };

  if (o.kind === "gif") {
    const { GIFEncoder, quantize, applyPalette } = await import("gifenc"), gif = GIFEncoder();
    // GIF counts in hundredths of a second. Spread the rounding so the length comes out right.
    const tick = (i: number) => Math.round((i * 100) / o.fps);
    for (let i = 0; i < total; i++) {
      await draw(i);
      const { data } = pen.getImageData(0, 0, canvas.width, canvas.height), colours = quantize(data, 256);
      gif.writeFrame(applyPalette(data, colours), canvas.width, canvas.height, { palette: colours, delay: (tick(i + 1) - tick(i)) * 10 });
      if (i % 4 === 0) await new Promise((r) => setTimeout(r));
    }
    gif.finish();
    return new Blob([gif.bytes() as BlobPart], { type: "image/gif" });
  }

  const m = await import("mediabunny");
  const format = o.kind === "mp4" ? new m.Mp4OutputFormat({ fastStart: "in-memory" }) : new m.WebMOutputFormat(), target = new m.BufferTarget();
  const size = { width: canvas.width, height: canvas.height };
  // H.264 plays everywhere. Where a browser can't write it, the newer ones still go in an MP4.
  const codec = await m.getFirstEncodableVideoCodec(o.kind === "mp4" ? ["avc", "hevc", "av1", "vp9"] : ["vp9", "vp8", "av1"], size);
  if (!codec) throw new Error("This browser can't make that kind of video. Try GIF, or use Chrome, Edge or Safari.");
  const output = new m.Output({ format, target });
  const source = new m.CanvasSource(canvas, { codec, bitrate: m.QUALITY_VERY_HIGH, keyFrameInterval: 2, ...(o.kind === "webm" && !doc.board.background ? { alpha: "keep" as const } : {}) });
  output.addVideoTrack(source, { frameRate: o.fps });
  await output.start();
  try {
    for (let i = 0; i < total; i++) { await draw(i); await source.add(i / o.fps, 1 / o.fps); }
    await output.finalize();
  } catch (e) { await output.cancel().catch(() => {}); throw e; }
  return new Blob([target.buffer!], { type: o.kind === "mp4" ? "video/mp4" : "video/webm" });
}
