/** Works out what was typed in a number field: `120*2`, `(300-20)/4`, or `50%` of what it was. Null if it isn't a sum. */
export function sum(text: string, was = 0): number | null {
  const s = text.replace(/,/g, ".").replace(/×/g, "*").replace(/÷/g, "/").replace(/−/g, "-").replace(/\s|px|°/g, "");
  let i = 0;
  const atom = (): number => {
    if (s[i] === "-") { i++; return -atom(); }
    if (s[i] === "+") { i++; return atom(); }
    if (s[i] === "(") { i++; const v = add(); if (s[i++] !== ")") return NaN; return v; }
    const m = s.slice(i).match(/^(\d+\.?\d*|\.\d+)/);
    if (!m) return NaN;
    i += m[0].length;
    if (s[i] === "%") { i++; return (+m[0] / 100) * was; }
    return +m[0];
  };
  const times = (): number => { let v = atom(); while (s[i] === "*" || s[i] === "/") v = s[i++] === "*" ? v * atom() : v / atom(); return v; };
  const add = (): number => { let v = times(); while (s[i] === "+" || s[i] === "-") v = s[i++] === "+" ? v + times() : v - times(); return v; };
  const v = add();
  return s && i === s.length && Number.isFinite(v) ? v : null;
}
