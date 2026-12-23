// What a project online is, and how things go wrong.
export interface Me { id: string; name: string; email: string; toured: boolean }
/** Its file in somebody's Google Drive. `role`: 1 look, 2 comment, 3 edit, 4 own. `linkRole` is what anyone with the link may do: 0 is nothing. */
export interface Online { id: string; link: string; url: string; name: string; role: number; linkRole: number; copies: boolean; preview: boolean; owner: string; seq: number; updated: string; localId?: string; deleted?: boolean }
export interface Person { id?: string; name?: string; email?: string; role: number; invited?: boolean; asks?: boolean }
export interface Note { id: string; parent?: string; userId?: string; name: string; body: string; screen?: string; node?: string; x: number; y: number; done?: boolean; edited?: boolean; at: string }

/** Why something couldn't be done. `kind` is for the program, the message for the person. "away" is no connection. */
export class Trouble extends Error { constructor(message: string, public kind = "", public code = 0) { super(message); } }
export const why = (e: unknown) => (e instanceof Error ? e.message : String(e));

export const ROLES = ["", "Can look", "Can comment", "Can edit", "Owner"] as const;
/** The link in this page's address, if it was opened from one. */
export function linkHere(): string {
  if (typeof location === "undefined") return "";
  return /^\/p\/([\w-]{20,80})\/?$/.exec(location.pathname)?.[1] ?? /^#p=([\w-]{20,80})$/.exec(location.hash)?.[1] ?? "";
}
