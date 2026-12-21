// What a new project can start from: a small app with its screens already linked, or a website at two sizes.
// Colours are shared values, so a brand or one change of colour reaches every screen.
import { enliven, ALIVE } from "./alive";
import { settle } from "./compose";
import { maker, signUp } from "./flow";
import { asSheet, sheetOf, TEQLI, usual } from "./style";
import { blankDoc, clone, type Doc, FORMAT_VERSION, type Link, type Look, makeFace, type TeqNode, type Token, uid } from "./model";
import { join, type Part } from "./project";

const COLOURS = { paper: ["Page", "#FBF4EE"], ink: ["Text", "#2A1730"], main: ["Main", "#E4532F"], onMain: ["Text on main", "#FFFFFF"], accent: ["Accent", "#5B3A86"], soft: ["Soft", "#F3E0D6"], edge: ["Edge", "#D9C3BB"], quiet: ["Quiet text", "#6E5A70"], card: ["Card", "#FFFFFF"] } as const;
type Colour = keyof typeof COLOURS;
const tokens = (): Token[] => Object.entries(COLOURS).map(([id, [name, value]]) => ({ id, name, type: "color", value }));
const of = (c: Colour) => COLOURS[c][1];

/** Drawn from its left and top, which is how a screen is thought of. */
const at = (x: number, y: number, width: number, height: number) => ({ x: x + width / 2, y: y + height / 2, width, height });
function box(name: string, place: Pick<Look, "x" | "y" | "width" | "height">, fill: Colour, more: Partial<Look> = {}, type: TeqNode["type"] = "rect"): TeqNode {
  return { id: uid(), type, name, look: { ...place, fill: of(fill), ...more }, tokens: { fill } };
}
function words(text: string, x: number, y: number, width: number, fontSize: number, colour: Colour = "ink", more: Partial<Look> = {}): TeqNode {
  return { id: uid(), type: "text", name: text.length > 24 ? `${text.slice(0, 22).trim()}…` : text, look: { ...at(x, y, width, Math.round(fontSize * 1.25)), text, fontSize, fontWeight: fontSize >= 22 ? 700 : 400, textColor: of(colour), align: "left", wrap: true, ...more }, tokens: { textColor: colour } };
}
function button(text: string, x: number, y: number, width: number, link?: Link, quiet = false): TeqNode {
  const look = { ...at(x, y, width, 54), text, fontSize: 17, fontWeight: 600, cornerRadius: 27 };
  return { id: uid(), type: "rect", name: text, look: quiet ? { ...look, textColor: of("ink") } : { ...look, fill: of("main"), textColor: of("onMain") }, tokens: quiet ? { textColor: "ink" } : { fill: "main", textColor: "onMain" }, ...(link && { link }) };
}
function screen(name: string, x: number, width: number, height: number, nodes: TeqNode[]): Part {
  const part: Part = { board: { id: uid("b"), name, x, y: 0, type: "app", width, height, background: of("paper"), tokens: { background: "paper" } }, nodes, inputs: [] };
  return part;
}
function project(name: string, page: string, parts: Part[]): Doc {
  const shared = { format: "teq" as const, formatVersion: FORMAT_VERSION, name, tokens: tokens() };
  for (const p of parts) settle({ ...shared, ...p });
  return join({ shared, pages: [{ id: uid("p"), name: page, screens: parts.map((p) => p.board.id) }], parts: Object.fromEntries(parts.map((p) => [p.board.id, p])), home: parts[0].board.id });
}

/** Four linked screens made of library elements, so typing, checking and pressing work from the first minute. */
export function anApp(): Doc {
  const start = { ...blankDoc(390, 844, "app"), style: { ...clone(TEQLI), name: "My style", primary: of("main"), secondary: of("accent"), background: of("paper"), text: of("ink") } };
  const sheet = sheetOf(start), { screen: make, put, words: say, low } = maker(sheet), M = 24;
  const welcome = make("first", (d) => {
    const body = box("Pip", { x: 195, y: 300, width: 190, height: 182 }, "main", {}, "ellipse");
    d.nodes!.push(body, ...makeFace(body));
    const y = say(d, "title", "Small things,\nremembered", 470, "words-h1", "ink");
    say(d, "more", "Pip keeps the little things in mind, so you don't have to.", y + 12, "words-body", "quiet");
    low(d, "go", "Get started", { to: "flow1", how: "slide" });
    enliven(d, body.id, ALIVE.find((a) => a.id === "curious")!);
  });
  const home = make("home", (d) => {
    let y = say(d, "title", "Morning, Ada", 72, "words-h2", "ink");
    y = say(d, "more", "Three things need you today.", y + 6, "words-body", "quiet");
    y = put(d, "card", "pip", y + 20, { title: "Say hello to Pip", text: "It has been a whole day.", icon: "heart", button: "" });
    const hello = put(d, "button", "hello", y + 12, { text: "Say hello", hug: false, kind: "second" }, { name: "Say hello", link: { to: "first", how: "fade" } });
    y = hello + 16;
    const tasks = [["Water the plants", "Kitchen", "leaf"], ["Call Tunde", "This afternoon", "phone"], ["Pay for the boat", "Friday", "wallet"], ["Book the dentist", "Next week", "calendar"], ["Return the drill", "To Bisi", "home"], ["Plan the picnic", "Saturday", "sun"]];
    for (const [i, [title, text, icon]] of tasks.entries()) y = put(d, "row", `task${i + 1}`, y + (i ? 8 : 0), { title, text, icon, note: "" }, { name: title }, 390 - M * 2);
    // Taller than a phone: the list scrolls, and the tabs stay at the bottom.
    if (y + 120 > d.board.height) Object.assign(d.board, { scroll: d.board.height, height: Math.ceil(y + 120) });
    put(d, "tabs", "tabs", 760, {}, { fixed: true }, 358);
  });
  const parts = [welcome, ...signUp(sheet, { back: true, end: "home" }).slice(0, 2), home], ids = new Map(parts.map((p) => [p.board.id, uid("b")]));
  for (const [i, p] of parts.entries()) {
    Object.assign(p.board, { id: ids.get(p.board.id), name: ["Welcome", "Sign up", "Code", "Home"][i], x: i * 470, y: 0 });
    for (const n of p.nodes ?? []) if (n.link?.to) n.link.to = ids.get(n.link.to)!;
  }
  const shared = { format: "teq" as const, formatVersion: FORMAT_VERSION, name: "My app", style: sheet.style, tokens: sheet.tokens };
  return join({ shared, pages: [{ id: uid("p"), name: "Page 1", screens: parts.map((p) => p.board.id) }], parts: Object.fromEntries(parts.map((p) => [p.board.id, p])), home: parts[0].board.id });
}

export function aWebsite(): Doc {
  const cards = [["Made by hand", "Each one takes a day, and it shows."], ["Sent the same week", "Anywhere in the country."], ["Mended for life", "Break it, and we fix it."]];
  const card = (i: number, x: number, y: number, w: number): TeqNode[] => [box(cards[i][0], at(x, y, w, 150), "card", { cornerRadius: 24 }), words(cards[i][0], x + 28, y + 36, w - 56, 22), words(cards[i][1], x + 28, y + 72, w - 56, 16, "quiet")];
  const big = box("Shape", at(880, 150, 440, 440), "soft", {}, "ellipse"), small = box("Shape", at(95, 440, 200, 200), "soft", {}, "ellipse");
  const faced = (b: TeqNode, k: number) => { const pot = { ...box("Pot", { x: b.look.x, y: b.look.y + 10 * k, width: 120 * k, height: 112 * k }, "main", { cornerRadius: 30 * k }) }; return [b, pot, ...makeFace(pot)]; };
  const computer = screen("Computer", 0, 1440, 900, [
    words("Clay & Co", 80, 40, 200, 24), ...["Shop", "Our story", "Visit"].map((t, i) => words(t, 960 + i * 130, 43, 120, 17)), ...faced(big, 2),
    words("Pots with a bit of life in them", 80, 190, 680, 68), words("Thrown, fired and painted in our own yard. No two are the same, and some of them look back at you.", 80, 390, 560, 20, "quiet"), button("See the pots", 80, 500, 190), button("Visit us", 286, 500, 130, undefined, true),
    ...card(0, 80, 670, 410), ...card(1, 515, 670, 410), ...card(2, 950, 670, 410),
  ]);
  const phone = screen("Phone", 1520, 390, 844, [words("Clay & Co", 24, 56, 200, 20), words("Pots with a bit of life in them", 24, 112, 342, 38), words("Thrown, fired and painted in our own yard.", 24, 226, 330, 17, "quiet"), button("See the pots", 24, 300, 342), ...faced(small, 1), ...card(0, 24, 670, 342)]);
  return project("My website", "Page 1", [computer, phone]);
}

export function aBlank(name = "Untitled", width = 390, height = 844, type = "app", mm?: number): Doc {
  const doc = blankDoc(width, height, type);
  doc.name = name;
  if (mm) doc.board.print = { width: mm };
  doc.style = usual.now ? asSheet(usual.now).style : clone(TEQLI);
  if (type === "print" || type === "graphic") doc.style.dark = false; // paper has no dark side
  if (usual.now) { doc.tokens = clone(usual.now.tokens); if (usual.now.fonts?.length) doc.fonts = clone(usual.now.fonts); }
  return doc;
}
