// Several people in one project at the same moment. What they send goes through a server of ours that can't read it: it is
// sealed with a key kept with the file in Google Drive, so whoever may open the file has it, and nobody else. Who may
// change the file also leaves a name for their signature there, which only they can write, so a change by somebody who may
// only look is not believed. Nothing depends on this: without it, changes come by way of Google Drive a few seconds later.
import { type Cells, diff, joinOrder, type Patch, patched, quiet } from "./cells";
import { store } from "./store";

const WHERE: string = import.meta.env?.VITE_LIVE ?? "wss://mcp.teqli.teqpace.com/live";
/** Past this, a value (a picture, mostly) waits for Google Drive. */
const BIG = 60_000, MOST = 200_000;
const enc = new TextEncoder(), dec = new TextDecoder();
export const b64 = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=/g, "");
const un64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
export const newKey = () => b64(crypto.getRandomValues(new Uint8Array(32)));

// ---- signing ------------------------------------------------------------------------------------

export interface Signer { name: string; key: CryptoKey }
let mine: Promise<Signer | null> | null = null;
/** This device's own signature, made once. Null where the browser can't: then this one only shows and hears. */
export const signer = () => (mine ??= (async () => {
  try {
    const kept = await store.get("live signature").catch(() => null), how = { name: "Ed25519" };
    if (kept) { const jwk = JSON.parse(kept); return { name: jwk.x as string, key: await crypto.subtle.importKey("jwk", jwk, how, false, ["sign"]) }; }
    const pair = (await crypto.subtle.generateKey(how, true, ["sign", "verify"])) as CryptoKeyPair, jwk = await crypto.subtle.exportKey("jwk", pair.privateKey);
    delete jwk.key_ops;
    await store.keep("live signature", JSON.stringify(jwk));
    return { name: jwk.x!, key: pair.privateKey };
  } catch { return null; }
})());
const known = new Map<string, Promise<CryptoKey>>();
async function signedBy(names: string[], sig: BufferSource, what: BufferSource) {
  for (const n of names) {
    let k = known.get(n);
    if (!k) known.set(n, (k = crypto.subtle.importKey("raw", un64(n), { name: "Ed25519" }, false, ["verify"]) as Promise<CryptoKey>));
    try { if (await crypto.subtle.verify({ name: "Ed25519" }, await k, sig, what)) return true; } catch { known.delete(n); }
  }
  return false;
}

// ---- the line --------------------------------------------------------------------------------------

/** `u` is who, by Google's number for them. `s` and `n` count one device's messages, so none can be played again. */
export interface Said { u: string; s: string; n: number; t: number; p: string; at?: unknown; do?: [string, string | null][]; saved?: true; hi?: true }
export interface Hearing {
  project: string; key: string; me: string; signer: Signer | null;
  /** The signatures Google Drive has for somebody who may change this. */
  names(who: string): string[];
  /** Connected, and how many others there are. */
  up(id: number, others: number[]): void; down(): void; came(id: number): void; gone(id: number): void;
  heard(from: number, m: Said, own: boolean): void;
  /** Somebody signed with a name that isn't there yet, or not any more. */
  strange(who: string): void;
}
const OLD = 10 * 60_000;

export class Line {
  id = 0;
  #ws: WebSocket | null = null;
  #timer = 0;
  #tries = 0;
  #ever = false;
  #over = false;
  #seal: Promise<{ room: string; key: CryptoKey }>;
  #sid = newKey().slice(0, 12);
  #n = 0;
  #last = new Map<string, number>();
  #out: Promise<unknown> = Promise.resolve();
  #in: Promise<unknown> = Promise.resolve();
  constructor(private h: Hearing) {
    const part = (what: string) => crypto.subtle.digest("SHA-256", enc.encode(`teqli ${what} ${h.key}`));
    this.#seal = (async () => ({ room: b64(new Uint8Array(await part("room"))), key: await crypto.subtle.importKey("raw", await part("seal"), "AES-GCM", false, ["encrypt", "decrypt"]) }))();
    this.#open();
  }
  async #open() {
    const { room } = await this.#seal;
    if (this.#over) return;
    let ws: WebSocket;
    try { ws = this.#ws = new WebSocket(WHERE); } catch { return; }
    ws.binaryType = "arraybuffer";
    ws.onopen = () => ws.send(room);
    ws.onmessage = (e) => {
      if (typeof e.data === "string") {
        const m = JSON.parse(e.data);
        this.#in = this.#in.then(() => {
          if (ws !== this.#ws) return;
          if (m.you) { this.id = m.you; this.#tries = 0; this.#ever = true; this.h.up(m.you, m.here); } else if (m.came) this.h.came(m.came); else if (m.gone) this.h.gone(m.gone);
        });
      } else this.#in = this.#in.then(() => (ws === this.#ws ? this.#read(new Uint8Array(e.data)) : undefined)).catch(() => {});
    };
    ws.onclose = () => {
      if (ws !== this.#ws) return;
      this.#ws = null;
      if (this.id) this.h.down();
      this.id = 0;
      if (this.#over) return;
      // A server that was never there isn't asked every minute.
      const wait = !this.#ever && this.#tries > 3 ? 5 * 60_000 : Math.min(60_000, 1000 * 2 ** this.#tries);
      this.#tries++;
      this.#timer = window.setTimeout(() => this.#open(), wait * (0.7 + Math.random() * 0.6));
    };
  }
  get open() { return this.id > 0; }
  close() { this.#over = true; clearTimeout(this.#timer); const ws = this.#ws; this.#ws = null; this.id = 0; ws?.close(); }
  /** Back online: no need to wait for the next try. */
  wake() { if (!this.#ws && !this.#over) { clearTimeout(this.#timer); this.#tries = 0; this.#open(); } }

  /** Returns its number. They leave in the order they were said. */
  say(m: Partial<Said>): number {
    const n = ++this.#n, { project, me, signer } = this.h, body = enc.encode(JSON.stringify({ ...m, u: me, s: this.#sid, n, t: Date.now(), p: project } satisfies Said));
    this.#out = this.#out.then(async () => {
      const { key } = await this.#seal, sig = signer ? new Uint8Array(await crypto.subtle.sign({ name: "Ed25519" }, signer.key, body)) : new Uint8Array(64);
      const iv = crypto.getRandomValues(new Uint8Array(12)), plain = new Uint8Array(64 + body.length);
      plain.set(sig); plain.set(body, 64);
      const shut = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, plain)), out = new Uint8Array(12 + shut.length);
      out.set(iv); out.set(shut, 12);
      if (this.#ws?.readyState === 1) this.#ws.send(out);
    }).catch(() => {});
    return n;
  }
  async #read(b: Uint8Array<ArrayBuffer>) {
    const from = new DataView(b.buffer).getUint32(0), { key } = await this.#seal;
    const plain = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: b.slice(4, 16) }, key, b.slice(16))), body = plain.slice(64), m: Said = JSON.parse(dec.decode(body));
    if (from === this.id) { if (m.s === this.#sid) this.h.heard(from, m, true); return; }
    if (m.p !== this.h.project || m.s === this.#sid || typeof m.u !== "string" || !(m.n > (this.#last.get(m.s) ?? 0)) || !(Math.abs(Date.now() - m.t) < OLD)) return;
    const names = this.h.names(m.u);
    // Changes need a signature Google Drive knows. So does a name that has one there: nobody can stand in for them.
    if (m.do || names.length) if (!(await signedBy(names, plain.slice(0, 64), body))) { this.h.strange(m.u); return; }
    this.#last.set(m.s, m.n);
    this.h.heard(from, m, false);
  }
}

// ---- in step --------------------------------------------------------------------------------------

const isOrder = (k: string) => /^[^/]+#(\/|$)/.test(k);
/**
 * Keeps one copy the same as everybody else's. All messages come to all in one order, the sender's own too. So for each value
 * the one that comes last counts: what others say about something is passed over while my own word on it is still on its way.
 */
export class InStep {
  #way = new Map<number, Map<string, string | undefined>>();
  constructor(private told: Cells) {}
  /** What was changed here that the others haven't heard. Null when nothing was. */
  news(now: Cells): [string, string | null][] | null {
    const p = [...quiet(diff(this.told, now), this.told)].filter(([, v]) => (v?.length ?? 0) < BIG), out: typeof p = [];
    for (let size = 0, i = 0; i < p.length && size < MOST; i++) { out.push(p[i]); size += p[i][0].length + (p[i][1]?.length ?? 0); }
    return out.length ? out : null;
  }
  sent(n: number, p: [string, string | null][]) { this.#way.set(n, new Map(p.map(([k]) => [k, this.told.get(k)]))); this.told = patched(this.told, new Map(p)); }
  /** My own words came round. Whatever comes after them is newer. */
  back(n: number) { for (const k of this.#way.keys()) if (k <= n) this.#way.delete(k); }
  /** Came another way, by Google Drive. */
  aside(p: Patch) { this.told = patched(this.told, p); }
  /** What to change here for somebody else's words: `put` is what to change, and `theirs` what of it is their doing. */
  take(p: [string, string | null][], now: Cells): { put: Patch; theirs: Patch } {
    const put: Patch = new Map(), theirs: Patch = new Map(), heard: Patch = new Map();
    for (const [k, v] of p) {
      const over = [...this.#way.values()].find((w) => w.has(k)), here = now.get(k) ?? null;
      if (!over) { theirs.set(k, v); heard.set(k, v); if (here !== v) put.set(k, v); continue; }
      // Mine comes after theirs. Two lists join, and the others hear how.
      if (!isOrder(k) || v === null || here === null) continue;
      const both = JSON.stringify(joinOrder(JSON.parse(over.get(k) ?? "[]"), JSON.parse(here), JSON.parse(v)));
      if (both !== here) { put.set(k, both); theirs.set(k, v); }
    }
    this.told = patched(this.told, heard);
    return { put, theirs };
  }
}
