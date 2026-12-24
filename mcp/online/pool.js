// A few workers, each doing one job at a time. One that takes too long, or falls over, is replaced.
import { Worker } from "node:worker_threads";

export function pool(size = 2, { most = 100_000, queue = 40, memory = 512 } = {}) {
  const waiting = [];
  let next = 1, closed = false;
  const make = () => {
    const w = { busy: null, ready: false, thread: new Worker(new URL("worker.js", import.meta.url), { resourceLimits: { maxOldGenerationSizeMb: memory } }) };
    w.thread.on("message", (m) => {
      if (m.ready) { w.ready = true; return give(); }
      if (!w.busy || w.busy.id !== m.id) return;
      const job = w.busy; w.busy = null; clearTimeout(job.timer);
      m.error !== undefined ? job.fail(Object.assign(new Error(m.error), { out: m.out })) : job.done(m.result);
      give();
    });
    w.thread.on("error", (e) => console.error("worker:", e.message));
    w.thread.on("exit", () => {
      if (closed) return;
      if (w.busy) { clearTimeout(w.busy.timer); w.busy.fail(new Error(w.busy.late ? "That took too long, so it was stopped. Try a simpler design or a smaller size." : "That design was too much to work on. Try a smaller size.")); }
      setTimeout(() => { all[all.indexOf(w)] = make(); }, w.ready ? 0 : 3000);
    });
    return w;
  };
  const all = Array.from({ length: size }, make);
  function give() {
    for (const w of all) {
      if (!w.ready || w.busy || !waiting.length) continue;
      const job = (w.busy = waiting.shift());
      job.timer = setTimeout(() => { job.late = true; w.ready = false; w.thread.terminate(); }, most);
      w.thread.postMessage({ id: job.id, ...job.work });
    }
  }
  return {
    run: (work) => new Promise((done, fail) => { if (waiting.length >= queue) return fail(new Error("Teqli is busy right now. Try again in a minute.")); waiting.push({ id: next++, work, done, fail }); give(); }),
    get ready() { return all.some((w) => w.ready); },
    close() { closed = true; return Promise.all(all.map((w) => w.thread.terminate())); },
  };
}
