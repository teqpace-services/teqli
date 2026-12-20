// Real Git objects, made with what a browser already has: SHA-1 and zlib. Only what History
// needs: files, folders and commits, each kept once under the hash of what's in it. Written
// out as files they are an ordinary repository, which tests/git.test.ts checks with Git itself.

/** Where objects live, squeezed, by hash. */
export interface Objects {
  has(id: string): Promise<boolean>;
  get(id: string): Promise<Uint8Array | null>;
  put(all: [string, Uint8Array][]): Promise<unknown>;
}
export type Files = Record<string, Uint8Array>;
export interface Commit { tree: string; parents: string[]; message: string; at: number }

const enc = new TextEncoder(), dec = new TextDecoder();
export const bytes = (text: string) => enc.encode(text);
export const text = (b: Uint8Array) => dec.decode(b);
const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
const raw = (h: string) => Uint8Array.from(h.match(/../g)!, (x) => parseInt(x, 16));
function concat(parts: Uint8Array[]) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}
// "deflate" is zlib's own format here, which is what Git uses.
const through = async (b: Uint8Array, s: CompressionStream | DecompressionStream) => new Uint8Array(await new Response(new Blob([b as BlobPart]).stream().pipeThrough(s as any)).arrayBuffer());

// A picture is the same bytes in every version: worked out, and opened, once.
const known = new WeakMap<Uint8Array, string>(), around = new Map<string, WeakRef<Uint8Array>>();
const remember = (id: string, b: Uint8Array) => { known.set(b, id); if (b.length > 20_000) around.set(id, new WeakRef(b)); };
async function frame(kind: string, body: Uint8Array): Promise<[string, Uint8Array]> {
  const whole = concat([bytes(`${kind} ${body.length}\0`), body]);
  return [hex(new Uint8Array(await crypto.subtle.digest("SHA-1", whole as BufferSource))), whole];
}

/** Keeps a set of objects, and only does the work for ones it hasn't got. */
class Writer {
  #made = new Map<string, Uint8Array>();
  constructor(private at: Objects) {}
  async add(kind: "blob" | "tree" | "commit", body: Uint8Array): Promise<string> {
    const was = kind === "blob" && known.get(body);
    if (was && (this.#made.has(was) || (await this.at.has(was)))) return was;
    const [id, whole] = await frame(kind, body);
    if (kind === "blob") remember(id, body);
    if (!this.#made.has(id) && !(await this.at.has(id))) this.#made.set(id, await through(whole, new CompressionStream("deflate")));
    return id;
  }
  async done() { if (this.#made.size) await this.at.put([...this.#made]); }
}

/** Keep some files. Gives back the hash of the folder that holds them. `done` waits until they're safely stored. */
export async function keep(at: Objects, files: Files): Promise<string> {
  const w = new Writer(at);
  const folder = async (prefix: string, names: string[]): Promise<string> => {
    const items: { name: string; dir: boolean; id: string }[] = [], inside = new Map<string, string[]>();
    for (const n of names) {
      const rest = n.slice(prefix.length), cut = rest.indexOf("/");
      if (cut < 0) items.push({ name: rest, dir: false, id: await w.add("blob", files[n]) });
      else { const d = rest.slice(0, cut); inside.set(d, [...(inside.get(d) ?? []), n]); }
    }
    for (const [name, all] of inside) items.push({ name, dir: true, id: await folder(`${prefix}${name}/`, all) });
    // Git's own order: by the bytes of the name, a folder as if it ended in a slash.
    const key = (i: { name: string; dir: boolean }) => hex(bytes(i.dir ? `${i.name}/` : i.name));
    items.sort((a, b) => (key(a) < key(b) ? -1 : 1));
    return w.add("tree", concat(items.flatMap((i) => [bytes(`${i.dir ? "40000" : "100644"} ${i.name}\0`), raw(i.id)])));
  };
  const id = await folder("", Object.keys(files));
  await w.done();
  return id;
}

export async function commit(at: Objects, c: Commit): Promise<string> {
  // One line for the name. Nobody's name or address goes in: this stays on the device.
  const who = `Teqli <> ${Math.floor(c.at / 1000)} +0000`, w = new Writer(at);
  const id = await w.add("commit", bytes([`tree ${c.tree}`, ...c.parents.map((p) => `parent ${p}`), `author ${who}`, `committer ${who}`, "", c.message.trim(), ""].join("\n")));
  await w.done();
  return id;
}

async function read(at: Objects, id: string): Promise<{ kind: string; body: Uint8Array }> {
  const packed = await at.get(id);
  if (!packed) throw new Error("Part of this version is missing.");
  const whole = await through(packed, new DecompressionStream("deflate")), end = whole.indexOf(0);
  return { kind: text(whole.subarray(0, end)).split(" ")[0], body: whole.subarray(end + 1) };
}
interface Item { name: string; dir: boolean; id: string }
async function items(at: Objects, tree: string): Promise<Item[]> {
  const { body } = await read(at, tree), out: Item[] = [];
  for (let i = 0; i < body.length; ) {
    const end = body.indexOf(0, i), [mode, ...name] = text(body.subarray(i, end)).split(" ");
    out.push({ name: name.join(" "), dir: mode === "40000", id: hex(body.subarray(end + 1, end + 21)) });
    i = end + 21;
  }
  return out;
}

/** The files of a folder. `want` leaves some out, such as pictures nobody is about to see. */
export async function open(at: Objects, tree: string, want: (path: string) => boolean = () => true, prefix = ""): Promise<Files> {
  const out: Files = {};
  await Promise.all((await items(at, tree)).map(async (i) => {
    if (i.dir) Object.assign(out, await open(at, i.id, want, `${prefix}${i.name}/`));
    else if (want(prefix + i.name)) {
      let b = around.get(i.id)?.deref();
      if (!b) { b = (await read(at, i.id)).body; remember(i.id, b); }
      out[prefix + i.name] = b;
    }
  }));
  return out;
}

/** Everything a folder is made of, itself included: for knowing what can be cleared away. */
export async function reach(at: Objects, tree: string, seen: Set<string>) {
  if (seen.has(tree)) return;
  seen.add(tree);
  for (const i of await items(at, tree)) if (i.dir) await reach(at, i.id, seen); else seen.add(i.id);
}

const u32 = (...n: number[]) => { const b = new Uint8Array(n.length * 4), v = new DataView(b.buffer); n.forEach((x, i) => v.setUint32(i * 4, x)); return b; };
/** An ordinary Git folder, ready for any Git tool: the files as they are now, and every commit up to `head`. */
export async function gitFolder(at: Objects, head: string, files: Files): Promise<{ name: string; bytes: Uint8Array }[]> {
  const seen = new Set<string>(), out: { name: string; bytes: Uint8Array }[] = [];
  let tip = "";
  for (let id: string | undefined = head; id; ) {
    const lines: string[] = text((await read(at, id)).body).split("\n"), tree = lines[0].slice(5);
    tip ||= tree;
    seen.add(id);
    await reach(at, tree, seen);
    id = lines.find((l) => l.startsWith("parent "))?.slice(7);
  }
  // Without its list of files Git would think they had all been taken out.
  const listed: Uint8Array[] = [], was = await open(at, tip), names = Object.keys(was).sort((a, b) => (hex(bytes(a)) < hex(bytes(b)) ? -1 : 1));
  for (const n of names) {
    const name = bytes(n), [id] = await frame("blob", was[n]), size = 62 + name.length;
    listed.push(u32(0, 0, 0, 0, 0, 0, 0o100644, 0, 0, 0), raw(id), new Uint8Array([Math.min(name.length, 0xfff) >> 8, name.length & 0xff]), name, new Uint8Array(8 - (size % 8)));
  }
  const index = concat([bytes("DIRC"), u32(2, names.length), ...listed]), sum = new Uint8Array(await crypto.subtle.digest("SHA-1", index as BufferSource));
  const add = (name: string, b: Uint8Array | string) => out.push({ name, bytes: typeof b === "string" ? bytes(b) : b });
  for (const [n, b] of Object.entries(files)) add(n, b);
  add(".git/HEAD", "ref: refs/heads/main\n");
  add(".git/config", "[core]\n\trepositoryformatversion = 0\n\tfilemode = false\n\tbare = false\n");
  add(".git/refs/heads/main", `${head}\n`);
  add(".git/index", concat([index, sum]));
  for (const id of seen) add(`.git/objects/${id.slice(0, 2)}/${id.slice(2)}`, (await at.get(id))!);
  return out;
}
