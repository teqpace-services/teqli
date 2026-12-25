// The person's own Google Drive: one ordinary .teq.json file for each project, in a folder called Teqli.
// Teqli can only see files it made there. Google Drive decides who may open which.
import { forget, KEY, pass } from "./google";
import type { Doc } from "./model";
import { type Me, type Note, type Online, type Person, Trouble } from "./server";

const API = "https://www.googleapis.com/drive/v3", UP = "https://www.googleapis.com/upload/drive/v3/files";
const FIELDS = "id,name,modifiedTime,trashed,shared,ownedByMe,headRevisionId,md5Checksum,size,appProperties,copyRequiresWriterPermission,owners(displayName),capabilities(canEdit,canComment,canShare),permissions(id,type,role)";
/** To somebody not signed in, Google gives the first part of the owner's email address as their name. That is nobody's business. */
const NAMELESS = FIELDS.replace("owners(displayName),", "");
const MAKER = "teqli", HOME = "teqli.drive.folder";
/** Past this, Google wants a file sent in two steps. */
const BIG = 4_500_000;

/** `rev` changes whenever what's inside does. `trail` names the last few saves, so a save can tell whether it was built on. */
export interface File extends Online {
  rev: string; trail: string[]; shared: boolean;
  /** The key for working in it at the same time, and the signatures of those who may change it, by Google's number for them. */
  live: string; signers: Record<string, string[]>;
}

const plain = (name: string) => name.replace(/\.teq(\.json)?$/, "");
function read(f: any): File {
  const can = f.capabilities ?? {}, role = f.ownedByMe ? 4 : can.canEdit ? 3 : can.canComment ? 2 : 1;
  return {
    id: f.id, link: f.id, url: linkTo(f.id), name: plain(f.name ?? ""), role, linkRole: (f.permissions ?? []).some((p: any) => p.type === "anyone") ? 1 : 0, copies: !f.copyRequiresWriterPermission, preview: false,
    owner: f.owners?.[0]?.displayName ?? "", seq: 0, updated: f.modifiedTime ?? "", localId: f.appProperties?.local, ...(f.trashed && { deleted: true }),
    rev: f.headRevisionId ?? f.md5Checksum ?? f.modifiedTime ?? "", trail: (f.appProperties?.trail ?? "").split(" ").filter(Boolean), shared: !!f.shared,
    live: f.appProperties?.live ?? "", signers: Object.fromEntries(Object.entries(f.appProperties ?? {}).filter(([k]) => k.startsWith("k.")).map(([k, v]) => [k.slice(2), String(v).split(" ")])),
  };
}
export const linkTo = (id: string) => `${typeof location !== "undefined" && /^http/.test(location.origin) ? location.origin : "https://teqli.teqpace.com"}/p/${id}`;

async function call(url: string, o: { method?: string; body?: BodyInit; type?: string; open?: boolean; wait?: number } = {}): Promise<Response> {
  const token = o.open ? "" : pass();
  if (!o.open && !token) throw new Trouble("Google needs you to connect again.", "sign-in");
  if (o.open) url += `${url.includes("?") ? "&" : "?"}key=${encodeURIComponent(KEY)}`;
  let r: Response;
  try {
    r = await fetch(url, { method: o.method ?? "GET", cache: "no-store", signal: AbortSignal.timeout(o.wait ?? 30_000), headers: { ...(token && { Authorization: `Bearer ${token}` }), ...(o.type && { "Content-Type": o.type }) }, ...(o.body !== undefined && { body: o.body }) });
  } catch { throw new Trouble("Google Drive can't be reached. Check your connection.", "away"); }
  if (r.ok) return r;
  const reason: string = (await r.json().catch(() => null))?.error?.errors?.[0]?.reason ?? "";
  if (r.status === 401) { if (!o.open) forget(); throw new Trouble("Google needs you to connect again.", "sign-in", 401); }
  if (r.status === 404) throw new Trouble("That project isn't there, or it's private.", "gone", 404);
  if (/quota/i.test(reason) && /storage/i.test(reason)) throw new Trouble("Your Google Drive is full. Make some room, and saving goes on by itself.", "full", r.status);
  if (r.status === 429 || r.status >= 500 || /rateLimit/i.test(reason)) throw new Trouble("Google Drive is busy. Trying again in a moment.", "busy", r.status);
  if (/sharingRateLimit/i.test(reason)) throw new Trouble("Google lets you invite only so many people a day. Try again tomorrow.", "failed", r.status);
  if (/invalidSharingRequest|cannotInviteNonGoogleUser/i.test(reason)) throw new Trouble("Google can't invite that address. Check it: it has to be one they use with Google.", "failed", r.status);
  if (r.status === 403) throw new Trouble("You may not change this one any more.", "may-not", 403);
  throw new Trouble("Google Drive didn't take that. Try again.", "failed", r.status);
}
const json = async (r: Promise<Response>) => (await r).json();
const at = (id: string) => `${API}/files/${encodeURIComponent(id)}`;
const JSON_ = "application/json; charset=UTF-8";
const patch = (id: string, body: object) => json(call(`${at(id)}?fields=${FIELDS}`, { method: "PATCH", type: JSON_, body: JSON.stringify(body) })).then(read);

/** What it is and what's in it go together, so nobody ever sees one without the other. */
async function send(id: string, about: object, text: string): Promise<File> {
  const method = id ? "PATCH" : "POST", to = id ? `${UP}/${encodeURIComponent(id)}` : UP, body = new Blob([text], { type: "application/json" });
  if (body.size > BIG) {
    const r = await call(`${to}?uploadType=resumable&fields=${FIELDS}`, { method, type: JSON_, body: JSON.stringify(about) }), next = r.headers.get("location");
    if (!next) throw new Trouble("Google Drive didn't take that. Try again.", "failed");
    return read(await json(call(next, { method: "PUT", type: "application/json", body, wait: 300_000 })));
  }
  const cut = `teqli-${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`;
  return read(await json(call(`${to}?uploadType=multipart&fields=${FIELDS}`, { method, type: `multipart/related; boundary=${cut}`, body: new Blob([`--${cut}\r\nContent-Type: ${JSON_}\r\n\r\n${JSON.stringify(about)}\r\n--${cut}\r\nContent-Type: application/json\r\n\r\n`, body, `\r\n--${cut}--`]), wait: 120_000 })));
}
const fileName = (doc: Doc) => `${(doc.name || "Untitled").slice(0, 200)}.teq.json`;
const search = (q: string, more = "") => json(call(`${API}/files?q=${encodeURIComponent(q)}&fields=nextPageToken,files(${FIELDS})&pageSize=200&orderBy=modifiedTime desc${more}`));

const ROLE = ["", "reader", "commenter", "writer", "owner"], numberOf = (role: string) => Math.max(0, ROLE.indexOf(role));

/** One time this file was saved, and by whom. */
export interface Save { id: string; at: number; who: string; me: boolean }
/** A comment and its answers. Where it belongs goes along as its anchor, which Google keeps as it is. */
const SAID = "id,content,createdTime,modifiedTime,author(displayName,me)", TALK = `${SAID},resolved,anchor,replies(${SAID},action,deleted)`;
function spoken(c: any, me: string, more: Partial<Note>): Note {
  const who = c.author?.displayName || "Somebody";
  // Google names people here, but doesn't say which account they are.
  return { x: 0.5, y: 0.5, ...more, id: more.id ?? c.id, name: who, userId: c.author?.me ? me : who, body: c.content ?? "", at: c.createdTime, ...(Date.parse(c.modifiedTime) - Date.parse(c.createdTime) > 2000 && !c.replies?.length && !c.resolved && { edited: true }) };
}
function placeIn(anchor: unknown): Partial<Note> {
  try {
    const a = JSON.parse(String(anchor)).teqli, share = (v: unknown) => (Number.isFinite(v) ? Math.min(1, Math.max(0, v as number)) : 0.5);
    return { ...(typeof a.screen === "string" && { screen: a.screen }), ...(typeof a.node === "string" && { node: a.node }), x: share(a.x), y: share(a.y) };
  } catch { return {}; }
}
function thread(c: any, me: string): Note[] {
  return [spoken(c, me, { ...placeIn(c.anchor), ...(c.resolved && { done: true }) }), ...(c.replies ?? []).filter((r: any) => !r.deleted && r.content).map((r: any) => spoken(r, me, { id: `${c.id}/${r.id}`, parent: c.id }))];
}
const talk = (id: string, note = "") => { const [c, r] = note.split("/"); return `${at(id)}/comments${c ? `/${encodeURIComponent(c)}` : ""}${r ? `/replies/${encodeURIComponent(r)}` : ""}`; };

let finding: Promise<string> | null = null;
/** The Teqli folder, made the first time. */
async function folder(again = false): Promise<string> {
  if (!again) try { const id = localStorage.getItem(HOME); if (id) return id; } catch { /* looked for */ }
  finding ??= (async () => {
    const found = await search(`appProperties has { key='${MAKER}' and value='folder' } and trashed = false`);
    const id: string = found.files[0]?.id ?? (await json(call(`${API}/files?fields=id`, { method: "POST", type: JSON_, body: JSON.stringify({ name: "Teqli", mimeType: "application/vnd.google-apps.folder", appProperties: { [MAKER]: "folder" } }) }))).id;
    try { localStorage.setItem(HOME, id); } catch { /* looked for again */ }
    return id;
  })().finally(() => (finding = null));
  return finding;
}

/** Google allows 124 bytes for a name and what it holds. */
export const shortOf = (rev: string) => `v.${rev.slice(-24)}`;
function fitting(name: string) { let out = name; while (new TextEncoder().encode(out).length > 90) out = [...out].slice(0, -1).join(""); return out; }

export const drive = {
  async me(): Promise<Me> { const u = (await json(call(`${API}/about?fields=user(displayName,emailAddress,permissionId)`))).user; return { id: u.permissionId, name: u.displayName || u.emailAddress, email: u.emailAddress, toured: false }; },
  /** `open` is how anybody with the link gets it, without signing in. */
  look: (id: string, open = false): Promise<File> => json(call(`${at(id)}?fields=${open ? NAMELESS : FIELDS}`, { open })).then(read),
  read: async (id: string, open = false): Promise<Doc> => JSON.parse(await (await call(`${at(id)}?alt=media`, { open, wait: 120_000 })).text()),
  /** Made once, even if the answer to an earlier try never came. */
  async make(local: string, doc: Doc, trail: string[]): Promise<{ file: File; fresh: boolean }> {
    const was = await search(`appProperties has { key='local' and value='${local.replace(/[\\']/g, "")}' } and trashed = false and 'me' in owners`);
    if (was.files[0]) return { file: read(was.files[0]), fresh: false };
    const about = async (again = false) => ({ name: fileName(doc), mimeType: "application/json", parents: [await folder(again)], appProperties: { [MAKER]: "project", local, trail: trail.join(" ") } }), text = JSON.stringify(doc);
    try { return { file: await send("", await about(), text), fresh: true }; } catch (e) { if ((e as Trouble).kind !== "gone") throw e; return { file: await send("", await about(true), text), fresh: true }; } // the folder was thrown away
  },
  save: (id: string, doc: Doc, trail: string[]) => send(id, { name: fileName(doc), appProperties: { trail: trail.join(" ") } }, JSON.stringify(doc)),
  /** The save that was there just before this one, or "" when Google doesn't say. */
  async before(id: string, rev: string): Promise<string> {
    const all: string[] = [];
    for (let next = ""; ; ) { const r = await json(call(`${at(id)}/revisions?fields=nextPageToken,revisions(id)&pageSize=1000${next && `&pageToken=${encodeURIComponent(next)}`}`)); all.push(...r.revisions.map((x: { id: string }) => x.id)); next = r.nextPageToken ?? ""; if (!next) break; }
    return all[all.indexOf(rev) - 1] ?? "";
  },
  old: async (id: string, rev: string): Promise<Doc> => JSON.parse(await (await call(`${at(id)}/revisions/${encodeURIComponent(rev)}?alt=media`, { wait: 120_000 })).text()),
  async list(): Promise<File[]> {
    const out: File[] = [];
    for (let next = ""; ; ) { const r = await search(`appProperties has { key='${MAKER}' and value='project' }`, next && `&pageToken=${encodeURIComponent(next)}`); out.push(...r.files.map(read)); next = r.nextPageToken ?? ""; if (!next) return out; }
  },
  /** Anyone with the link can look, or only the people it was shared with. */
  async open(id: string, yes: boolean): Promise<File> {
    if (yes) await call(`${at(id)}/permissions?fields=id`, { method: "POST", type: JSON_, body: JSON.stringify({ type: "anyone", role: "reader", allowFileDiscovery: false }) });
    else { const all = (await json(call(`${at(id)}?fields=permissions(id,type)`))).permissions ?? []; for (const p of all) if (p.type === "anyone") await call(`${at(id)}/permissions/${encodeURIComponent(p.id)}`, { method: "DELETE" }); }
    return drive.look(id);
  },
  /** Google still shows what is in the bin to anyone it was open to, so it is closed first. Putting it back opens it again. */
  async bin(id: string) { const was = await drive.look(id); if (was.linkRole) await drive.open(id, false); await patch(id, { trashed: true, appProperties: { open: was.linkRole ? "yes" : null } }); },
  async back(id: string) {
    const f = await json(call(`${at(id)}?fields=appProperties`));
    await patch(id, { trashed: false, appProperties: { open: null } });
    if (f.appProperties?.open) await drive.open(id, true);
  },
  erase: async (id: string) => { await call(at(id), { method: "DELETE" }).catch((e: Trouble) => { if (e.kind !== "gone") throw e; }); },
  /** Everybody who was let in by name, the owner first. */
  async people(id: string): Promise<Person[]> {
    const out: Person[] = [];
    for (let next = ""; ; ) { const r = await json(call(`${at(id)}/permissions?fields=nextPageToken,permissions(id,type,role,displayName,emailAddress,deleted)&pageSize=100${next && `&pageToken=${encodeURIComponent(next)}`}`)); out.push(...(r.permissions ?? []).filter((p: any) => p.type === "user" && !p.deleted).map((p: any) => ({ id: p.id, name: p.displayName || p.emailAddress, email: p.emailAddress, role: numberOf(p.role) }))); next = r.nextPageToken ?? ""; if (!next) break; }
    return out.sort((a, b) => b.role - a.role || (a.name ?? "").localeCompare(b.name ?? ""));
  },
  /** Google sends them an email with the link. Only the owner may let others in. */
  async invite(id: string, email: string, role: number, words: string) {
    await json(call(`${at(id)}?fields=id`, { method: "PATCH", type: JSON_, body: JSON.stringify({ writersCanShare: false }) }));
    await call(`${at(id)}/permissions?fields=id&sendNotificationEmail=true&emailMessage=${encodeURIComponent(words)}`, { method: "POST", type: JSON_, body: JSON.stringify({ type: "user", role: ROLE[role], emailAddress: email }) });
  },
  roleOf: (id: string, person: string, role: number) => call(`${at(id)}/permissions/${encodeURIComponent(person)}?fields=id`, { method: "PATCH", type: JSON_, body: JSON.stringify({ role: ROLE[role] }) }),
  letGo: (id: string, person: string) => call(`${at(id)}/permissions/${encodeURIComponent(person)}`, { method: "DELETE" }),

  async notes(id: string, me: string): Promise<Note[]> {
    const out: Note[] = [];
    for (let next = ""; ; ) { const r = await json(call(`${talk(id)}?fields=nextPageToken,comments(${TALK})&pageSize=100${next && `&pageToken=${encodeURIComponent(next)}`}`)); for (const c of r.comments ?? []) out.push(...thread(c, me)); next = r.nextPageToken ?? ""; if (!next) return out.sort((a, b) => a.at.localeCompare(b.at)); }
  },
  async comment(id: string, body: string, where: Pick<Note, "screen" | "node" | "x" | "y">): Promise<string> { return (await json(call(`${talk(id)}?fields=id`, { method: "POST", type: JSON_, body: JSON.stringify({ content: body, anchor: JSON.stringify({ teqli: where }) }) }))).id; },
  async answer(id: string, note: string, body: string, action?: "resolve" | "reopen"): Promise<string> { return `${note}/${(await json(call(`${talk(id, note)}/replies?fields=id`, { method: "POST", type: JSON_, body: JSON.stringify({ ...(body && { content: body }), ...(action && { action }) }) }))).id}`; },
  reword: (id: string, note: string, body: string) => call(`${talk(id, note)}?fields=id`, { method: "PATCH", type: JSON_, body: JSON.stringify({ content: body }) }),
  unsay: (id: string, note: string) => call(talk(id, note), { method: "DELETE" }),

  /** Google keeps these for about a month, and named ones for good. The oldest first. */
  async saves(id: string): Promise<{ saves: Save[]; names: Record<string, string> }> {
    const all: Save[] = [], about = json(call(`${at(id)}?fields=appProperties`));
    for (let next = ""; ; ) { const r = await json(call(`${at(id)}/revisions?fields=nextPageToken,revisions(id,modifiedTime,lastModifyingUser(displayName,me))&pageSize=1000${next && `&pageToken=${encodeURIComponent(next)}`}`)); all.push(...r.revisions.map((x: any) => ({ id: x.id, at: Date.parse(x.modifiedTime), who: x.lastModifyingUser?.displayName || "Somebody", me: !!x.lastModifyingUser?.me }))); next = r.nextPageToken ?? ""; if (!next) break; }
    return { saves: all, names: (await about).appProperties ?? {} };
  },
  async nameSave(id: string, rev: string, name: string) {
    await call(`${at(id)}/revisions/${encodeURIComponent(rev)}?fields=id`, { method: "PATCH", type: JSON_, body: JSON.stringify({ keepForever: true }) });
    await patch(id, { appProperties: { [shortOf(rev)]: fitting(name) } });
  },
  /** What working at the same time needs, kept with the file: only those who may change it can write here. */
  livePart: (id: string, part: Record<string, string | null>) => patch(id, { appProperties: part }),
  /** Somebody else's: off my list. */
  leave: async (id: string, me: string) => { await call(`${at(id)}/permissions/${encodeURIComponent(me)}`, { method: "DELETE" }).catch(() => {}); },
  forgetFolder() { try { localStorage.removeItem(HOME); } catch { /* looked for again */ } },
};
