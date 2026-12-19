// Shows a moment of a timeline, or a state's look, exactly as the engine will.
import type { LiveNode, TeqliScene } from "../../../bindings/web/teqli.js";
import { loadTeqli } from "../../../bindings/web/teqli.js";
import type { Doc, Property, StateLook, TeqNode, Track } from "./model";

const STATE = "\u0000state";
type Engine = Awaited<ReturnType<typeof loadTeqli>>;

/** A state's look as a track, so one small part of the engine can show both. */
const asTracks = (look: StateLook): Track[] =>
  (["x", "y", "rotation", "scale", "opacity", "fill", "stroke", "textColor"] as Property[])
    .filter((p) => look[p as keyof StateLook] !== undefined)
    .map((p) => {
      const v = look[p as keyof StateLook] as number | string;
      return { timeline: STATE, property: p, keys: [{ t: 0, v }] };
    });

export class Preview {
  #engine: Engine | null = null;
  #scene: TeqliScene | null = null;
  #json = "";
  ready: Promise<void>;
  constructor() { this.ready = loadTeqli().then((e) => { this.#engine = e; }); }

  /** Every node as it is at `time`, or with the named state's look on one node. */
  at(doc: Doc, timeline: string, time: number, state?: { node: string; name: string }): LiveNode[] | null {
    if (!this.#engine) return null;
    const nodes = (doc.nodes ?? []).map((n): TeqNode => {
      const { id, type, look, rig } = n;
      const tracks = state ? (n.id === state.node ? asTracks(n.states?.[state.name] ?? {}) : undefined) : n.tracks?.filter((t) => t.timeline === timeline);
      // Opacity multiplies in a track but replaces in a state.
      if (state && tracks) for (const t of tracks) if (t.property === "opacity") for (const k of t.keys) k.v = (k.v as number) / (look.opacity || 1);
      return { id, type, look, ...(rig ? { rig } : {}), ...(tracks?.length ? { tracks } : {}) };
    });
    const id = state ? STATE : timeline, length = doc.timelines?.find((t) => t.id === timeline)?.duration ?? 1;
    const json = JSON.stringify({ format: "teq", formatVersion: doc.formatVersion, board: doc.board, nodes, timelines: [{ id, duration: length }] });
    try {
      if (json !== this.#json || !this.#scene) {
        this.#scene?.free();
        this.#scene = null;
        this.#scene = this.#engine.load(json);
        this.#json = json;
      }
      this.#scene.seek(id, state ? 0 : time);
      return nodes.map((_, i) => this.#scene!.node(i));
    } catch { return null; }
  }
}
