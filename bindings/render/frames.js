// MIT OR Apache-2.0. Turning movement that was worked out frame by frame into as few keys as will do.

/** Which of some samples are needed so that straight lines between them stay within `slack` of the rest. */
export function keep(values, slack) {
  const n = values.length;
  if (n < 2) return n ? [0] : [];
  if (values.every((v) => v.every((x, i) => Math.abs(x - values[0][i]) <= slack[i] / 4))) return [0];
  const out = new Set([0, n - 1]), todo = [[0, n - 1]];
  while (todo.length) {
    const [a, b] = todo.pop();
    let worst = 1, at = -1;
    for (let i = a + 1; i < b; i++) {
      const k = (i - a) / (b - a);
      for (let j = 0; j < slack.length; j++) {
        const off = Math.abs(values[i][j] - (values[a][j] + (values[b][j] - values[a][j]) * k)) / slack[j];
        if (off > worst) { worst = off; at = i; }
      }
    }
    if (at > 0) { out.add(at); todo.push([a, at], [at, b]); }
  }
  return [...out].sort((a, b) => a - b);
}

/** Keys for one property, or none if it never differs from `rest`. */
export function keysOf(values, rest, slack, fps) {
  const at = keep(values.map((v) => [v]), [slack]);
  if (at.length === 1 && Math.abs(values[0] - rest) <= slack / 4) return null;
  return at.map((i) => ({ t: +(i / fps).toFixed(4), v: +values[i].toFixed(4), ease: "linear" }));
}

/** Angles without jumps: each the turn nearest to the one before. */
export function unwound(deg) {
  let last = deg[0] ?? 0;
  return deg.map((d) => (last = d + Math.round((last - d) / 360) * 360));
}
