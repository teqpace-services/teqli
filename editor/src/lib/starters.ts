// What a new project can start from: a small app with its screens already linked, or a website at two sizes.
// Colours are shared values, so a brand or one change of colour reaches every screen.
import { enliven, ALIVE } from "./alive";
import { settle } from "./compose";
import { asSheet, TEQLI, usual } from "./style";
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
const field = (label: string, value: string, y: number): TeqNode[] => [
  words(label, 24, y, 342, 14, "ink", { fontWeight: 600 }),
  { ...box(`${label} field`, at(24, y + 24, 342, 52), "card", { cornerRadius: 14, stroke: "#D9C3BB", strokeWidth: 1.5 }), tokens: { fill: "card", stroke: "edge" } },
  words(value, 42, y + 40, 300, 16),
];
const back = (): TeqNode => ({ ...box("Back", at(20, 56, 44, 44), "card", { cornerRadius: 22, text: "←", textColor: of("ink"), fontSize: 20, fontWeight: 600 }), tokens: { fill: "card", textColor: "ink" }, link: { back: true } });

function screen(name: string, x: number, width: number, height: number, nodes: TeqNode[]): Part {
  const part: Part = { board: { id: uid("b"), name, x, y: 0, type: "app", width, height, background: of("paper"), tokens: { background: "paper" } }, nodes, inputs: [] };
  return part;
}
function project(name: string, page: string, parts: Part[]): Doc {
  const shared = { format: "teq" as const, formatVersion: FORMAT_VERSION, name, tokens: tokens() };
  for (const p of parts) settle({ ...shared, ...p });
  return join({ shared, pages: [{ id: uid("p"), name: page, screens: parts.map((p) => p.board.id) }], parts: Object.fromEntries(parts.map((p) => [p.board.id, p])), home: parts[0].board.id });
}

export function anApp(): Doc {
  const W = 390, H = 844;
  const body = { ...box("Pip", { x: 195, y: 300, width: 190, height: 182 }, "main", {}, "ellipse") };
  const home = screen("Home", 1410, W, H, [
    words("Morning, Ada", 24, 72, 300, 30), words("Two things need you today.", 24, 114, 320, 16, "quiet"),
    box("Big card", at(24, 156, 342, 170), "soft", { cornerRadius: 24 }), words("Say hello to Pip", 46, 182, 200, 22), words("It has been a whole day.", 46, 214, 190, 15, "quiet"), button("Say hello", 46, 250, 130),
    ...[["Water the plants", "Today"], ["Call Tunde", "This afternoon"], ["Pay for the boat", "Friday"]].flatMap(([a, b], i) => [box(a, at(24, 350 + i * 86, 342, 74), "card", { cornerRadius: 18 }), words(a, 44, 364 + i * 86, 240, 17, "ink", { fontWeight: 600 }), words(b, 44, 389 + i * 86, 240, 14, "quiet")]),
  ]);
  const code = screen("Code", 940, W, H, [back(),
    words("Check your email", 24, 124, 342, 30), words("We sent four numbers to ada@example.com.", 24, 170, 330, 16, "quiet"),
    ...["4", "2", "", ""].map((n, i): TeqNode => ({ ...box(`Number ${i + 1}`, at(24 + i * 88, 244, 76, 76), "card", { cornerRadius: 18, text: n || undefined, fontSize: 28, fontWeight: 700, textColor: of("ink"), stroke: "#D9C3BB", strokeWidth: 1.5 }), tokens: { fill: "card", textColor: "ink", stroke: "edge" } })),
    button("Check it", 24, 752, 342, { to: home.board.id, how: "rise" }),
  ]);
  const sign = screen("Sign up", 470, W, H, [back(),
    words("Make your account", 24, 124, 342, 30), words("It takes about a minute.", 24, 166, 330, 16, "quiet"), ...field("Your name", "Ada Obi", 224), ...field("Email", "ada@example.com", 322),
    button("Send my code", 24, 752, 342, { to: code.board.id, how: "slide" }),
  ]);
  const welcome = screen("Welcome", 0, W, H, [body, ...makeFace(body), words("Small things,\nremembered", 24, 478, 342, 38), words("Pip keeps the little things in mind, so you don't have to.", 24, 586, 330, 17, "quiet"), button("Get started", 24, 752, 342, { to: sign.board.id, how: "slide" })]);
  enliven(welcome as Doc, body.id, ALIVE.find((a) => a.id === "curious")!);
  return project("My app", "Page 1", [welcome, sign, code, home]);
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
