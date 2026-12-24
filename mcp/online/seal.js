// Notes only this server can write or read. What it needs to remember about a person is handed to their Claude, sealed,
// so there is nothing to keep here. `kind` stops one sort of note being used as another.
import { createCipheriv, createDecipheriv, createHash, hkdfSync, randomBytes } from "node:crypto";

export function sealer(secret) {
  if (Buffer.byteLength(secret ?? "") < 32) throw new Error("TEQLI_SECRET must be at least 32 letters.");
  const key = Buffer.from(hkdfSync("sha256", secret, "teqli-mcp", "seal 1", 32));
  return {
    seal(kind, what, seconds) {
      const iv = randomBytes(12), c = createCipheriv("aes-256-gcm", key, iv).setAAD(Buffer.from(kind));
      const body = Buffer.concat([c.update(JSON.stringify({ ...what, ...(seconds && { exp: Math.floor(Date.now() / 1000) + seconds }) })), c.final()]);
      return Buffer.concat([iv, c.getAuthTag(), body]).toString("base64url");
    },
    /** What was sealed, or null: not ours, changed, another kind, or too old. */
    open(kind, note) {
      try {
        const b = Buffer.from(String(note), "base64url"), d = createDecipheriv("aes-256-gcm", key, b.subarray(0, 12), { authTagLength: 16 }).setAAD(Buffer.from(kind)).setAuthTag(b.subarray(12, 28));
        const what = JSON.parse(Buffer.concat([d.update(b.subarray(28)), d.final()]).toString());
        return what.exp && what.exp < Date.now() / 1000 ? null : what;
      } catch { return null; }
    },
  };
}
export const sha = (s, as = "base64url") => createHash("sha256").update(s).digest(as);
