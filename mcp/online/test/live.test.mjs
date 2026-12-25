// The live connection on its own: rooms, order, and what it turns away.
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { connect } from "node:net";
import { test } from "node:test";
import { live } from "../live.js";

const site = "https://teqli.example";
async function up(most) {
  const server = createServer(), talk = live({ sites: [site], from: () => "1.2.3.4", ...(most && { most: { message: 300_000, room: 30, perAddress: 40, all: 3000, waiting: 4_000_000, ...most } }) });
  server.on("upgrade", talk.open);
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const port = server.address().port, all = [];
  return { port, talk, close() { for (const w of all) w.close(); talk.close(); server.close(); },
    async person(room) {
      const w = new WebSocket(`ws://127.0.0.1:${port}/live`, { headers: { Origin: site } }), got = [], more = []; all.push(w); w.binaryType = "arraybuffer";
      w.onmessage = (e) => { got.push(typeof e.data === "string" ? JSON.parse(e.data) : Buffer.from(e.data)); more.splice(0).forEach((f) => f()); };
      const shut = new Promise((r) => { w.onclose = (e) => r(e.code); });
      await new Promise((ok, no) => { w.onopen = ok; w.onerror = no; });
      if (room) w.send(room);
      return { w, got, shut, async next() { while (!got.length) await new Promise((r) => more.push(r)); return got.shift(); } };
    } };
}
const A = "a".repeat(32), B = "b".repeat(32);
/** What a browser would never send. */
const raw = (port, lines, then) => new Promise((done) => { const s = connect(port, "127.0.0.1", () => s.write(`${lines.join("\r\n")}\r\n\r\n`)); let out = Buffer.alloc(0), said = false; s.on("data", (d) => { out = Buffer.concat([out, d]); if (then && !said && out.includes("\r\n\r\n")) { said = true; s.write(then); } }); s.on("close", () => done(out)); s.on("error", () => done(out)); });
const HI = (origin = site) => ["GET /live HTTP/1.1", "Host: x", "Upgrade: websocket", "Connection: Upgrade", "Sec-WebSocket-Version: 13", "Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==", `Origin: ${origin}`];

test("a room passes everything on, to the sender too, and to nobody else", async () => {
  const s = await up(), a = await s.person(A), hiA = await a.next(), b = await s.person(A), hiB = await b.next(), c = await s.person(B); await c.next();
  assert.deepEqual(hiB.here, [hiA.you]); assert.deepEqual(await a.next(), { came: hiB.you });
  a.w.send(Buffer.from("hello"));
  for (const x of [a, b]) { const m = await x.next(); assert.equal(m.readUInt32BE(0), hiA.you); assert.equal(m.subarray(4).toString(), "hello"); }
  b.w.close(); assert.deepEqual(await a.next(), { gone: hiB.you }); assert.equal(c.got.length, 0);
  s.close();
});
test("everybody gets the same order", async () => {
  const s = await up(), all = []; for (let i = 0; i < 4; i++) { const p = await s.person(A); all.push(p); }
  await new Promise((r) => setTimeout(r, 50)); for (const p of all) p.got.length = 0;
  for (let i = 0; i < 25; i++) all.forEach((p, j) => p.w.send(Buffer.from(`${j}-${i}`)));
  const said = []; for (const p of all) { const l = []; while (l.length < 100) l.push((await p.next()).subarray(4).toString()); said.push(l.join()); }
  assert.equal(new Set(said).size, 1); s.close();
});
test("big ones, in pieces or not", async () => {
  const s = await up(), a = await s.person(A); await a.next();
  for (const n of [125, 126, 65_535, 65_536, 290_000]) { a.w.send(Buffer.alloc(n, 7)); const m = await a.next(); assert.equal(m.length, n + 4); assert.ok(m.subarray(4).every((x) => x === 7)); }
  a.w.send(Buffer.alloc(300_001)); assert.equal(await a.shut, 1009); s.close();
});
test("what is turned away", async () => {
  const s = await up({ room: 2, perAddress: 4 });
  assert.match((await raw(s.port, HI("https://elsewhere.example"))).toString(), /^HTTP\/1.1 403/);
  assert.match((await raw(s.port, HI().filter((l) => !/Key/.test(l)))).toString(), /^HTTP\/1.1 400/);
  assert.match((await raw(s.port, HI(), Buffer.from([0x81, 2, 65, 65]))).subarray(-2).toString("hex"), /03ea/, "not masked");
  const a = await s.person("short"); assert.equal(await a.shut, 4000);
  const b = await s.person(); b.w.send(Buffer.from("before saying which room")); assert.equal(await b.shut, 4000);
  const [c, d] = [await s.person(A), await s.person(A)], e = await s.person(A); assert.equal(await e.shut, 4001, "a full room"); await c.next(); await d.next();
  const f = await s.person(B), g = await s.person(B); await f.next(); await g.next();
  assert.match((await raw(s.port, HI())).toString(), /^HTTP\/1.1 503/, "too many from one place");
  for (let i = 0; i < 400; i++) f.w.send(Buffer.from("x")); assert.equal(await f.shut, 4008, "too much at once");
  s.close(); await new Promise((r) => setTimeout(r, 50)); assert.equal(s.talk.size, 0);
});
