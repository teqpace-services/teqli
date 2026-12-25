// Passing messages between people who have the same project open, at once. Every message arrives sealed: the key is with the
// file in Google Drive, so this can't read them, and it keeps nothing. It only knows how many are in a room, and gives
// everybody the messages in the same order, the sender too, which is how two changes to one thing end the same everywhere.
import { createHash } from "node:crypto";

const MAGIC = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";
const MOST = { message: 300_000, room: 30, perAddress: 40, all: 3000, waiting: 4_000_000 };

/** One message, as the browser wants it: 1 is words, 2 is bytes, 8 to 10 are the connection's own. */
export function frame(kind, data) {
  const n = data.length, head = n < 126 ? Buffer.from([0x80 | kind, n]) : n < 65_536 ? Buffer.from([0x80 | kind, 126, n >> 8, n & 255]) : Buffer.alloc(10);
  if (n >= 65_536) { head[0] = 0x80 | kind; head[1] = 127; head.writeBigUInt64BE(BigInt(n), 2); }
  return Buffer.concat([head, data]);
}

export function live({ sites, from, most = MOST }) {
  const rooms = new Map(), everyone = new Set(), addresses = new Map();
  let count = 0;

  function join(me, name) {
    const room = rooms.get(name) ?? new Set();
    if (room.size >= most.room) return me.end(4001);
    rooms.set(name, room.add(me));
    me.room = name;
    me.tell({ you: me.id, here: [...room].filter((x) => x !== me).map((x) => x.id) });
    for (const x of room) if (x !== me) x.tell({ came: me.id });
  }
  function gone(me) {
    if (!everyone.delete(me)) return;
    const left = (addresses.get(me.address) ?? 1) - 1, room = rooms.get(me.room);
    if (left > 0) addresses.set(me.address, left); else addresses.delete(me.address);
    if (!room) return;
    room.delete(me);
    if (!room.size) rooms.delete(me.room); else for (const x of room) x.tell({ gone: me.id });
  }

  function heard(me, kind, data) {
    // So many a second, and so much: a busy hand is about 25 messages, and a big change now and then.
    const now = Date.now();
    me.left = Math.min(200, me.left + ((now - me.at) / 1000) * 60); me.room_ = Math.min(3_000_000, me.room_ + ((now - me.at) / 1000) * 300_000); me.at = now;
    if (--me.left < 0 || (me.room_ -= data.length) < 0) return me.end(4008);
    if (kind === 1) { const name = data.toString(); if (me.room || !/^[\w-]{20,60}$/.test(name)) return me.end(4000); return join(me, name); }
    if (!me.room) return me.end(4000);
    const id = Buffer.alloc(4); id.writeUInt32BE(me.id);
    const out = frame(2, Buffer.concat([id, data]));
    for (const x of rooms.get(me.room)) x.send(out);
  }

  /** Somebody wants to stay connected. */
  function open(req, socket, head) {
    const no = (status) => { socket.end(`HTTP/1.1 ${status}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`); }, key = req.headers["sec-websocket-key"], address = from(req) ?? "";
    socket.on("error", () => socket.destroy());
    if (!/websocket/i.test(req.headers.upgrade ?? "") || !key || req.headers["sec-websocket-version"] !== "13") return no("400 Bad Request");
    if (!sites.includes(req.headers.origin)) return no("403 Forbidden");
    if (everyone.size >= most.all || (addresses.get(address) ?? 0) >= most.perAddress) return no("503 Service Unavailable");
    socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${createHash("sha1").update(key + MAGIC).digest("base64")}\r\n\r\n`);
    socket.setNoDelay(true); socket.setTimeout(0);
    addresses.set(address, (addresses.get(address) ?? 0) + 1);
    const me = {
      id: (count = (count + 1) % 0xffffffff), address, room: "", left: 200, room_: 3_000_000, at: Date.now(), alive: true, socket,
      // Somebody whose line is too slow to keep up starts again later, instead of filling our memory.
      send(bytes) { if (socket.writableLength > most.waiting) return me.end(4008); if (socket.writable) socket.write(bytes); },
      tell(o) { me.send(frame(1, Buffer.from(JSON.stringify(o)))); },
      end(code = 1000) { if (socket.writable) { const b = Buffer.alloc(2); b.writeUInt16BE(code); socket.end(frame(8, b)); } gone(me); setTimeout(() => socket.destroy(), 1000).unref(); },
    };
    everyone.add(me);
    let all = head?.length ? Buffer.from(head) : Buffer.alloc(0), parts = [], size = 0, first = 0;
    const read = () => {
      while (everyone.has(me) && all.length >= 2) {
        const kind = all[0] & 15, fin = all[0] & 128; let n = all[1] & 127, at = 2;
        if (!(all[1] & 128) || all[0] & 112) return me.end(1002); // browsers always mask theirs
        if (n === 126) { if (all.length < 4) return; n = all.readUInt16BE(2); at = 4; } else if (n === 127) { if (all.length < 10) return; const big = all.readBigUInt64BE(2); if (big > BigInt(most.message)) return me.end(1009); n = Number(big); at = 10; }
        if (size + n > most.message) return me.end(1009);
        if (all.length < at + 4 + n) return;
        const mask = all.subarray(at, at + 4), data = Buffer.from(all.subarray(at + 4, at + 4 + n));
        for (let i = 0; i < n; i++) data[i] ^= mask[i & 3];
        all = all.subarray(at + 4 + n);
        if (kind === 8) return me.end();
        if (kind === 9) { me.send(frame(10, data)); continue; }
        if (kind === 10) continue;
        if (kind === 1 || kind === 2) { if (parts.length) return me.end(1002); first = kind; } else if (kind || !parts.length) return me.end(1002);
        parts.push(data); size += n;
        if (!fin) continue;
        const whole = parts.length > 1 ? Buffer.concat(parts) : data; parts = []; size = 0;
        heard(me, first, whole);
      }
    };
    socket.on("data", (d) => { me.alive = true; all = all.length ? Buffer.concat([all, d]) : d; read(); });
    socket.on("close", () => gone(me)); socket.on("end", () => { gone(me); socket.end(); });
    read();
  }
  // A line that went dead without a word is let go after a minute at most.
  const beat = setInterval(() => { for (const x of everyone) { if (!x.alive) { gone(x); x.socket.destroy(); continue; } x.alive = false; x.send(frame(9, Buffer.alloc(0))); } }, 25_000);
  beat.unref();
  return { open, get size() { return everyone.size; }, close() { clearInterval(beat); for (const x of [...everyone]) x.end(1001); } };
}
