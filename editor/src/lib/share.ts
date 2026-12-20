// A link that holds the whole design. Everything after the # stays in the browser: it is never sent to a server.
import { tidy } from "./files";
import type { Doc } from "./model";

const through = async (bytes: Uint8Array, by: GenericTransformStream) => new Uint8Array(await new Response(new Blob([bytes as BlobPart]).stream().pipeThrough(by as ReadableWritablePair)).arrayBuffer());

/** Past this, many apps cut a link short. Past `MOST`, some browsers do. */
export const LONG = 8_000, MOST = 1_000_000;

export async function pack(doc: Doc): Promise<string> {
  // The style's own logo pictures stay home: those placed on the design travel in its assets.
  const { logos: _, logoDark: __, ...style } = doc.style ?? {};
  const bytes = await through(new TextEncoder().encode(JSON.stringify(tidy(doc.style ? { ...doc, style: style as Doc["style"] } : doc))), new CompressionStream("deflate-raw"));
  let s = "";
  for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
export async function unpack(text: string): Promise<string> {
  const bytes = Uint8Array.from(atob(text.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
  return new TextDecoder().decode(await through(bytes, new DecompressionStream("deflate-raw")));
}
/** Where the play page is: beside this editor, or on the public site. */
export const playPage = () => String(new URL("../play/", /^https:/.test(location.href) && /\/editor\//.test(location.pathname) ? location.href : "https://teqli.teqpace.com/editor/"));
