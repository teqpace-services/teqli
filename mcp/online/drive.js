// A person's own Google Drive, kept the same way the editor keeps it (editor/src/lib/drive.ts): one .teq.json file for each
// project, in a folder called Teqli. Nothing is kept here. Google decides what a person may open; Teqli sees only files it made.
import { randomBytes } from "node:crypto";
import { Moved, Wrong } from "../tools.js";

const GOOGLE = process.env.TEQLI_GOOGLE_API || "https://www.googleapis.com"; // a pretend one in tests
const API = `${GOOGLE}/drive/v3`, UP = `${GOOGLE}/upload/drive/v3/files`;
const FIELDS = "id,name,modifiedTime,trashed,headRevisionId,md5Checksum,size,webViewLink,appProperties,capabilities(canEdit)";
const JSON_ = "application/json; charset=UTF-8", MAKER = "teqli", BIG = 4_500_000;
/** The largest design taken on here. The editor on the website has room for more. */
const MOST = 25_000_000;
export const SITE = "https://teqli.teqpace.com";

/** Google says the sign-in is over: Claude has to renew it. */
export class SignedOut extends Error {}

/** What a person or Claude gives for a design: its link, or the code in it. */
export function idOf(path) {
  const id = String(path ?? "").trim().replace(/^https?:\/\/[^/]+\/p\//, "").replace(/[/?#].*$/, "");
  if (!/^[A-Za-z0-9_-]{10,120}$/.test(id)) throw new Wrong(`Say which design by its link, like ${SITE}/p/..., or find it with teqli_list.`);
  return id;
}
const newTag = () => randomBytes(4).toString("hex").slice(0, 6);
const longer = (trail) => [...trail, newTag()].slice(-12).join(" ");
const plain = (name = "") => name.replace(/\.teq(\.json)?$/, "");
const fileName = (name) => `${(name || "Untitled").slice(0, 200)}.teq.json`;
const about = (f) => ({ id: f.id, name: plain(f.name), rev: f.headRevisionId ?? f.md5Checksum ?? f.modifiedTime ?? "", trail: (f.appProperties?.trail ?? "").split(" ").filter(Boolean), updated: f.modifiedTime, trashed: !!f.trashed, size: +(f.size ?? 0), view: f.webViewLink, ours: f.appProperties?.[MAKER] });

export function drive(token) {
  async function call(url, { method = "GET", body, type, wait = 25_000 } = {}) {
    let r;
    try { r = await fetch(url, { method, body, redirect: "error", signal: AbortSignal.timeout(wait), headers: { Authorization: `Bearer ${token}`, ...(type && { "Content-Type": type }) } }); }
    catch { throw new Wrong("Google Drive can't be reached right now. Try again in a moment."); }
    if (r.ok) return r;
    const reason = (await r.json().catch(() => null))?.error?.errors?.[0]?.reason ?? "";
    if (r.status === 401) throw new SignedOut("Google needs the person to connect again.");
    if (r.status === 404) throw new Wrong("That design isn't there, or Teqli may not open it. If somebody shared it, open its link in the browser once.");
    if (/quota/i.test(reason) && /storage/i.test(reason)) throw new Wrong("The person's Google Drive is full.");
    if (r.status === 429 || r.status >= 500 || /rateLimit/i.test(reason)) throw new Wrong("Google Drive is busy. Try again in a moment.");
    if (r.status === 403) throw new Wrong("The person may look at this design, but not change it.");
    throw new Wrong("Google Drive didn't take that. Try again.");
  }
  const json = async (...a) => (await call(...a)).json();
  const at = (id) => `${API}/files/${encodeURIComponent(id)}`;
  const search = (q, more = "") => json(`${API}/files?q=${encodeURIComponent(q)}&fields=files(${encodeURIComponent(FIELDS)})&pageSize=100&orderBy=${encodeURIComponent("modifiedTime desc")}${more}`);

  async function send(id, meta, body, type = "application/json") {
    const method = id ? "PATCH" : "POST", to = id ? `${UP}/${encodeURIComponent(id)}` : UP, data = Buffer.from(body);
    if (data.length > BIG) {
      const next = (await call(`${to}?uploadType=resumable&fields=${FIELDS}`, { method, type: JSON_, body: JSON.stringify(meta) })).headers.get("location");
      if (!next || new URL(next).origin !== new URL(GOOGLE).origin) throw new Wrong("Google Drive didn't take that. Try again.");
      return about(await json(next, { method: "PUT", type, body: data, wait: 60_000 }));
    }
    const cut = `teqli-${randomBytes(12).toString("hex")}`;
    return about(await json(`${to}?uploadType=multipart&fields=${FIELDS}`, { method, type: `multipart/related; boundary=${cut}`, wait: 40_000, body: Buffer.concat([Buffer.from(`--${cut}\r\nContent-Type: ${JSON_}\r\n\r\n${JSON.stringify(meta)}\r\n--${cut}\r\nContent-Type: ${type}\r\n\r\n`), data, Buffer.from(`\r\n--${cut}--`)]) }));
  }
  async function folder() {
    const found = await search(`appProperties has { key='${MAKER}' and value='folder' } and trashed = false`);
    return found.files[0]?.id ?? (await json(`${API}/files?fields=id`, { method: "POST", type: JSON_, body: JSON.stringify({ name: "Teqli", mimeType: "application/vnd.google-apps.folder", appProperties: { [MAKER]: "folder" } }) })).id;
  }
  const me = {
    who: async () => (await json(`${API}/about?fields=user(permissionId)`)).user.permissionId,
    async look(id) {
      const f = about(await json(`${at(id)}?fields=${FIELDS}`));
      if (f.trashed) throw new Wrong("That design is in the bin in Google Drive.");
      if (f.size > MOST) throw new Wrong("That design is too big to work on here, most likely because of its pictures. Open its link in the browser.");
      return f;
    },
    async doc(id, rev) {
      const text = await (await call(`${at(id)}${rev ? `/revisions/${encodeURIComponent(rev)}` : ""}?alt=media`, { wait: 40_000 })).text();
      try { const doc = JSON.parse(text); if (doc?.board) return doc; } catch { /* said below */ }
      throw new Wrong("That file isn't a Teqli design.");
    },
    async list(words) {
      const safe = String(words ?? "").slice(0, 100).replace(/[\\']/g, "\\$&");
      return (await search(`appProperties has { key='${MAKER}' and value='project' } and trashed = false${safe && ` and name contains '${safe}'`}`)).files.map(about);
    },
    async make(name, text) { return send("", { name: fileName(name), mimeType: "application/json", parents: [await folder()], appProperties: { [MAKER]: "project", local: `c${randomBytes(9).toString("hex")}`, trail: longer([]) } }, text); },
    save: (f, name, text) => send(f.id, { name: fileName(name), appProperties: { trail: longer(f.trail) } }, text),
    /** The save just before this one, or "" when Google doesn't say. */
    async before(id, rev) {
      const all = [];
      for (let next = "", i = 0; i < 20; i++) { const r = await json(`${at(id)}/revisions?fields=nextPageToken,revisions(id)&pageSize=1000${next && `&pageToken=${encodeURIComponent(next)}`}`); all.push(...r.revisions.map((x) => x.id)); next = r.nextPageToken ?? ""; if (!next) break; }
      return all[all.indexOf(rev) - 1] ?? "";
    },
    /** Something made from a design, for the person to take. */
    async put(name, data, type) { return send("", { name, mimeType: type, parents: [await folder()], appProperties: { [MAKER]: "export" } }, data, type); },
  };
  return me;
}

/** Where the tools keep designs, for one person and one call (see ../tools.js). */
export function driveStore(token, kit) {
  const d = drive(token), link = (id) => `${SITE}/p/${id}`, names = new Map();
  const store = {
    drive: d,
    async read(path) { const id = idOf(path), f = await d.look(id); names.set(id, f.name); return { file: id, version: f.rev, doc: await d.doc(id) }; },
    place: (path, _name, join) => (join && path ? idOf(path) : ""),
    has: (id) => !!id,
    async write(id, text, doc, was) {
      if (Buffer.byteLength(text) > MOST) throw new Wrong("The design is too big. Use smaller pictures.");
      if (!id) { const f = await d.make(doc.name, text); return { file: f.id, version: f.rev }; }
      const f = await d.look(id);
      if (was !== undefined && f.rev !== was) throw new Moved("The design was changed at the same moment. Try again.");
      let now = await d.save(f, doc.name, text), joined = false;
      // Google can't refuse a save that somebody got in just before. Then theirs is the one before ours, and is put back in.
      for (let from = f.rev, mine = doc, tries = 0; tries < 3; tries++) {
        const before = await d.before(id, now.rev).catch(() => "");
        if (!before || before === from) break;
        const { toCells, diff, patched, docFrom, tidy } = await kit(), base = toCells(await d.doc(id, from)), theirs = toCells(await d.doc(id, before));
        const both = docFrom(patched(theirs, diff(base, toCells(mine))));
        if (!both) break;
        joined = true; from = now.rev; mine = tidy(both);
        now = await d.save(now, mine.name, JSON.stringify(mine));
      }
      return { file: id, version: now.rev, joined };
    },
    say: link,
    picture() { throw new Wrong("A picture can't be added from here. Open the design with teqli_panel: the person can add their picture there."); },
    about: (id, name) => ({ file: id, key: `c${id.slice(-40)}`, name, link: link(id), often: 4000 }),
  };
  return store;
}
