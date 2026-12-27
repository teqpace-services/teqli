// The editor inside a chat with Claude: a page Claude shows beside it (MCP Apps), which talks to Claude by messages.
// `pnpm build:chat` makes that page. In every other build `claude` is false and none of this is used.
export const claude = import.meta.env.MODE === "chat";

export interface Host { theme?: "light" | "dark"; displayMode?: string; availableDisplayModes?: string[] }
interface Content { type: string; text?: string }
interface Result { isError?: boolean; content?: Content[]; structuredContent?: Record<string, unknown> }
interface Said { id?: number | string; method?: string; params?: any; result?: any; error?: { message: string } }

const waiting = new Map<number, (m: Said) => void>(), heard: ((h: Host) => void)[] = [];
let next = 1, can: Record<string, unknown> = {}, host: Host = {}, given: (r: Result) => void;
/** What Claude opened the page with. */
const opened = new Promise<Result>((done) => (given = done));
let leaving: () => Promise<unknown> = async () => {};

const post = (m: object) => parent.postMessage({ jsonrpc: "2.0", ...m }, "*");
export function ask<T = any>(method: string, params: object, most = 30_000): Promise<T> {
  return new Promise((done, fail) => {
    const id = next++, late = most ? window.setTimeout(() => { waiting.delete(id); fail(new Error("Claude didn't answer.")); }, most) : 0;
    waiting.set(id, (m) => { clearTimeout(late); if (m.error) fail(new Error(m.error.message)); else done(m.result); });
    post({ id, method, params });
  });
}
/** One of the connector's own tools for this page. Their answers are JSON. */
export async function tool<T = any>(name: string, args: object): Promise<T> {
  const r = await ask<Result>("tools/call", { name, arguments: args }), text = r.content?.find((c) => c.type === "text")?.text ?? "";
  if (r.isError) throw new Error(text || "That didn't work.");
  return JSON.parse(text);
}

export const onHost = (f: (h: Host) => void) => { heard.push(f); f(host); };
function context(h: Host) { host = { ...host, ...h }; for (const f of heard) f(host); }
export const allows = (what: string) => what in can;
/** `f` is given a moment to finish before the page is taken away. */
export const beforeLeaving = (f: () => Promise<unknown>) => { leaving = f; };
export const height = (px: number) => post({ method: "ui/notifications/size-changed", params: { height: px } });
/** Only works right after a press. */
export async function widen() { const r = await ask<{ mode: string }>("ui/request-display-mode", { mode: "fullscreen" }); context({ displayMode: r.mode }); return r.mode === "fullscreen"; }
export const tellClaude = (text: string) => allows("updateModelContext") ? ask("ui/update-model-context", { content: [{ type: "text", text }] }).catch(() => {}) : Promise.resolve();

/** Says something in the chat for the person, which Claude then answers. Not every chat tells beforehand whether it can. */
export async function sayInChat(text: string) {
  const r = await ask<{ isError?: boolean }>("ui/message", { role: "user", content: [{ type: "text", text }] }, allows("message") ? 60_000 : 20_000);
  if (r?.isError) throw new Error("The chat didn't take it.");
}

const base64 = (blob: Blob) => new Promise<string>((done, fail) => { const r = new FileReader(); r.onload = () => done(String(r.result).split(",")[1] ?? ""); r.onerror = () => fail(r.error); r.readAsDataURL(blob); });
/** A page in a chat can't download by itself: Claude asks the person, then saves it. */
export async function give(name: string, blob: Blob): Promise<string | null> {
  if (!allows("downloadFile")) throw new Error("This chat can't save files. Ask Claude to export it instead.");
  const r = await ask<{ isError?: boolean }>("ui/download-file", { contents: [{ type: "resource", resource: { uri: `file:///${encodeURIComponent(name)}`, mimeType: blob.type || "application/octet-stream", blob: await base64(blob) } }] }, 0);
  return r?.isError ? null : name;
}

/** What the page would do by itself in a browser, done in the ways a chat allows. */
function manners() {
  const plain = window.fetch.bind(window), bytes = (b64: string) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  window.fetch = async (what, how) => {
    const url = String(what instanceof Request ? what.url : what), data = /^data:([^,]*?)(;base64)?,(.*)$/s.exec(url);
    if (data) return new Response(data[2] ? bytes(data[3]) : decodeURIComponent(data[3]), { headers: { "Content-Type": data[1] } });
    // Big and seldom needed, so it isn't in the page.
    if (url.startsWith("ui://")) { const r = await ask("resources/read", { uri: url }); return new Response(bytes(r.contents[0].blob), { headers: { "Content-Type": "application/wasm" } }); }
    return plain(what, how);
  };
  document.addEventListener("click", (e) => {
    const a = (e.target as Element).closest?.<HTMLAnchorElement>("a[href]");
    if (a && /^https?:/.test(a.href)) { e.preventDefault(); ask("ui/open-link", { url: a.href }, 0).catch(() => {}); }
  });
  // Some chats don't let a page send a form, and then nobody hears that it was filled in.
  const send = (form: HTMLFormElement, by: HTMLElement | null) => { if (form.reportValidity()) form.dispatchEvent(new SubmitEvent("submit", { bubbles: true, cancelable: true, submitter: by })); };
  document.addEventListener("click", (e) => { const b = (e.target as Element).closest?.<HTMLButtonElement>("form button"); if (b?.form && b.type === "submit" && !b.disabled && !e.defaultPrevented) { e.preventDefault(); send(b.form, b); } });
  document.addEventListener("keydown", (e) => { const i = e.target as HTMLInputElement; if (e.key === "Enter" && !e.isComposing && !e.defaultPrevented && i.tagName === "INPUT" && i.form) { e.preventDefault(); send(i.form, null); } });
}

/** Say hello, and wait for the design Claude opened this page for. */
export async function meet(): Promise<Record<string, unknown>> {
  manners();
  addEventListener("message", (e) => {
    if (e.source !== parent) return;
    const m = e.data as Said;
    if (typeof m?.id === "number" && !m.method) { const f = waiting.get(m.id); waiting.delete(m.id); f?.(m); }
    else if (m?.method === "ui/notifications/tool-result") given(m.params ?? {});
    else if (m?.method === "ui/notifications/tool-cancelled") given({ isError: true, content: [{ type: "text", text: "Opening the design was stopped." }] });
    else if (m?.method === "ui/notifications/host-context-changed") context(m.params ?? {});
    else if (m?.method === "ui/resource-teardown") leaving().catch(() => {}).finally(() => post({ id: m.id, result: {} }));
    else if (m?.method === "ping") post({ id: m.id, result: {} });
  });
  const hello = await ask("ui/initialize", { protocolVersion: "2026-01-26", appInfo: { name: "teqli-editor", version: "0.1.0" }, appCapabilities: { availableDisplayModes: ["inline", "fullscreen"] } });
  can = hello.hostCapabilities ?? {};
  context(hello.hostContext ?? {});
  post({ method: "ui/notifications/initialized", params: {} });
  const r = await opened;
  if (r.isError || !r.structuredContent) throw new Error(r.content?.find((c) => c.text)?.text ?? "Claude couldn't open the design.");
  return r.structuredContent;
}
