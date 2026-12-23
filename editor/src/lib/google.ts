// Signing in with Google, straight from this page. Teqli has no accounts of its own: Google says who it is, and lets
// us at the files Teqli made in their Drive, for an hour at a time. Nothing of theirs passes through a server of ours.
import { desktop } from "./files";
import { type Me, Trouble } from "./server";

// Both are public, and only work on the addresses listed for them at Google. Without them the editor keeps
// everything on this device. They come from the build: see editor/.env.trial.
const ID: string = import.meta.env.VITE_GOOGLE_ID ?? "";
export const KEY: string = import.meta.env.VITE_GOOGLE_KEY ?? "";
/** Google doesn't sign people in inside other apps' windows, so the desktop app keeps to this computer. */
export const able = !desktop && !!ID && !!KEY;

const SCOPE = "https://www.googleapis.com/auth/drive.file", PASS = "teqli.google";
interface Answer { access_token: string; expires_in: number; error?: string }
interface Gsi { initTokenClient(o: object): { requestAccessToken(): void }; hasGrantedAllScopes(a: Answer, scope: string): boolean }
const gsi = () => (globalThis as { google?: { accounts?: { oauth2?: Gsi } } }).google?.accounts?.oauth2;

let loading: Promise<void> | null = null;
/** Google's own script, fetched only for people who use it. A window can only open right at a click, so it has to be here before. */
export function prepare(): Promise<void> {
  if (gsi()) return Promise.resolve();
  loading ??= new Promise<void>((done, fail) => {
    const s = document.createElement("script");
    s.src = "https://accounts.google.com/gsi/client";
    s.onload = () => done();
    s.onerror = () => { s.remove(); fail(new Trouble("Google can't be reached. Check your connection.", "away")); };
    document.head.append(s);
  }).catch((e) => { loading = null; throw e; });
  return loading;
}
export const prepared = () => !!gsi();

const kept = (): { t: string; until: number } | null => { try { return JSON.parse(localStorage.getItem(PASS) ?? "null"); } catch { return null; } };
/** How long Google lets us go on without asking again. Every tab shares it. */
export const left = () => Math.max(0, (kept()?.until ?? 0) - Date.now());
export const pass = () => (left() > 0 ? kept()!.t : "");
export function forget() { try { localStorage.removeItem(PASS); } catch { /* it runs out */ } }

const WHY: Record<string, string> = { popup_failed_to_open: "Your browser stopped Google's window. Allow pop-ups for this page, then try again.", popup_closed: "Google's window was closed before the end.", access_denied: "Google wasn't allowed to let Teqli in." };
/** Call it from a click. With `who`, somebody who said yes before has nothing to choose, and the window closes by itself. */
export function ask(who = ""): Promise<void> {
  return new Promise((done, fail) => {
    const g = gsi(), no = (kind: string) => fail(new Trouble(WHY[kind] ?? "Google couldn't sign you in. Try again.", kind === "popup_failed_to_open" ? "blocked" : "stopped"));
    if (!g) return no("");
    g.initTokenClient({
      client_id: ID, scope: SCOPE, prompt: "", ...(who && { login_hint: who }),
      callback: (a: Answer) => {
        if (a.error) return no(a.error);
        if (!g.hasGrantedAllScopes(a, SCOPE)) return fail(new Trouble("Teqli needs the Google Drive box ticked, to save your designs there. Try again and tick it.", "unticked"));
        try { localStorage.setItem(PASS, JSON.stringify({ t: a.access_token, until: Date.now() + (a.expires_in - 60) * 1000 })); } catch { return fail(new Trouble("This browser doesn't let Teqli remember that you signed in.", "stopped")); }
        done();
      },
      error_callback: (e: { type: string }) => no(e.type),
    }).requestAccessToken();
  });
}

const ME = "teqli.me";
export const keptMe = (): Me | null => { try { return JSON.parse(localStorage.getItem(ME) ?? "null"); } catch { return null; } };
export function keepMe(me: Me | null) { try { if (me) localStorage.setItem(ME, JSON.stringify(me)); else localStorage.removeItem(ME); } catch { /* until it closes */ } }
