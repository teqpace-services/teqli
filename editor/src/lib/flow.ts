// Screens people always need, made only of library elements: signing up, sending money, when things go wrong,
// and a home page for a website.
import { ALIVE, enliven } from "./alive";
import { settle } from "./compose";
import type { Props } from "./element-kit";
import { newElement } from "./element-samples";
import { kindOf } from "./elements";
import { blankDoc, type Doc, type Link, type TeqNode } from "./model";
import type { Part } from "./project";
import type { Sheet } from "./style";

const M = 24;
/** Attached to it, however deep. */
const partOf = (d: Doc, n: TeqNode, id: string): boolean => { for (let p = n.rig?.parent, i = 0; p && i < 64; p = d.nodes!.find((x) => x.id === p)?.rig?.parent, i++) if (p === id) return true; return false; };
export const FLOW_NAMES = ["Sign up", "Code", "Welcome"];
/** What screens are put together with, from library elements in one style. A screen taller than `shows` scrolls. */
export function maker(sheet: Pick<Sheet, "style" | "tokens">, W = 390, H = 844) {
  const screen = (id: string, build: (d: Doc) => void, tall = H): Part => {
    const d: Doc = { ...blankDoc(W, tall, "app"), style: sheet.style, tokens: structuredClone(sheet.tokens) };
    if (tall > H) d.board.scroll = H;
    d.board.id = id; d.board.tokens = { background: "paper" }; d.nodes = [];
    build(d); settle(d);
    return { board: d.board, nodes: d.nodes, inputs: d.inputs ?? [], ...(d.timelines?.length && { timelines: d.timelines }) };
  };
  /** Adds it at a height, and says where it ends. */
  const put = (d: Doc, kind: string, id: string, y: number, props: Props, more: Partial<TeqNode> = {}, width = W - M * 2, x = W / 2) => {
    d.nodes!.push({ ...newElement(kindOf(kind)!, id, x, y + 24, width, props), ...more });
    settle(d);
    const k = d.nodes!.find((n) => n.id === id)!.look;
    return k.y + k.height / 2;
  };
  /** Like `put`, but its top is at y, however tall it turns out. */
  const under = (d: Doc, kind: string, id: string, y: number, props: Props, more: Partial<TeqNode> = {}, width = W - M * 2, x = W / 2) => {
    put(d, kind, id, y, props, more, width, x);
    const n = d.nodes!.find((x) => x.id === id)!, by = y + n.look.height / 2 - n.look.y;
    for (const m of d.nodes!) if (m === n || partOf(d, m, id)) m.look.y += by;
    settle(d);
    return n.look.y + n.look.height / 2;
  };
  const words = (d: Doc, id: string, text: string, y: number, as: string, color: string, width = W - M * 2, x = W / 2, align: "left" | "center" = "left") => {
    d.nodes!.push({ id, type: "text", name: text, look: { x, y, width, height: 20, text, wrap: true, align }, tokens: { words: as, textColor: color } });
    settle(d);
    const k = d.nodes!.find((n) => n.id === id)!.look;
    k.y = y + k.height / 2; settle(d);
    return y + k.height;
  };
  const low = (d: Doc, id: string, text: string, link: Link, kind = "main") => { put(d, "button", id, H - 100, { text, hug: false, kind }, { name: text, link }); };
  /** A way back at the top left, and where what is under it starts. */
  const back = (d: Doc) => {
    put(d, "icon-button", "back", 48, { icon: "arrow-left", kind: "plain", keeps: false, aloud: "Back" }, { name: "Back", link: { back: true } }, 48);
    d.nodes!.find((n) => n.id === "back")!.look.x = 40; settle(d);
    return 104;
  };
  return { screen, put, under, words, low, back };
}
/** `back` gives the later ones a way back, and `end` is where the code leads instead of the welcome screen. */
export function signUp(sheet: Pick<Sheet, "style" | "tokens">, { back = false, end = "flow3" } = {}): Part[] {
  const { screen, put, words, low, back: way } = maker(sheet);
  const top = (d: Doc) => (back ? way(d) : 64);
  return [
    screen("flow1", (d) => {
      let y = put(d, "progress", "step", top(d), { label: "Step 1 of 3", value: 0.33 });
      y = words(d, "title", "Make your account", y + 24, "words-h3", "ink");
      y = words(d, "more", "It takes about a minute.", y + 8, "words-body", "quiet");
      y = put(d, "field", "name", y + 24, { kind: "text", label: "Your name", hint: "Ada Obi", help: "", wrong: "Tell us what to call you" });
      y = put(d, "field", "email", y + 16, {});
      put(d, "switch", "remind", y + 12, { text: "Remind me to water", on: true });
      low(d, "send", "Send my code", { to: "flow2", how: "slide", check: true });
    }),
    screen("flow2", (d) => {
      let y = put(d, "progress", "step", top(d), { label: "Step 2 of 3", value: 0.66 });
      y = words(d, "title", "Check your email", y + 24, "words-h3", "ink");
      y = words(d, "more", "We sent you four numbers. Any four will do here, except 0000.", y + 8, "words-body", "quiet");
      y = put(d, "field", "code", y + 24, { kind: "code", label: "Your code", hint: "4207", help: "", wrong: "That isn't the code we sent", max: "4", pattern: "(?!0000)[0-9]{4}" });
      put(d, "button", "again", y + 8, { text: "Send it again", kind: "plain", small: true });
      low(d, "check", "Check it", { to: end, how: "slide", check: true });
    }),
    screen("flow3", (d) => {
      let y = put(d, "hooray", "welcome", 96, { title: "You're in", text: "Your first plant is waiting" }, {}, 300);
      y = put(d, "card", "plant", y + 32, {});
      put(d, "switch", "remind", y + 12, { text: "Remind me to water", on: true });
      low(d, "start", "Start again", { to: "flow1", how: "fade" }, "second");
    }),
  ];
}
/** What it is made of, and how many of each. */
export const madeFrom = (parts: Part[]): [string, number][] => { const m = new Map<string, number>(); for (const p of parts) for (const n of p.nodes ?? []) if (n.element) m.set(n.element.kind, (m.get(n.element.kind) ?? 0) + 1); return [...m].sort((a, b) => b[1] - a[1]); };

type Sheetish = Pick<Sheet, "style" | "tokens">;
const arrive = (d: Doc, ids: string[], how = "slide-up") => { const p = ALIVE.find((a) => a.id === how)!; ids.forEach((id, i) => enliven(d, id, p, i)); };

/** How much, from where, a last look, and sent. */
export function sendMoney(sheet: Sheetish): Part[] {
  const { screen, put, words, low, back } = maker(sheet);
  return [
    screen("money1", (d) => {
      let y = put(d, "balance", "balance", 56, { label: "You have", title: "₦245,800.50", yes: "", no: "" });
      y = words(d, "title", "Send to Chidi Eze", y + 28, "words-h3", "ink");
      y = put(d, "field", "amount", y + 16, { kind: "amount", label: "How much", hint: "₦0", help: "Up to ₦200,000 a day", wrong: "Send ₦100 or more" });
      put(d, "payment-method", "from", y + 16, { label: "Pay from", count: "2", at: "1", t1: "Wallet", d1: "₦245,800 left", k1: "wallet", t2: "Debit card", d2: "•••• 4821", k2: "card" });
      low(d, "next", "Next", { to: "money2", how: "slide", check: true });
    }),
    screen("money2", (d) => {
      let y = words(d, "title", "Check it", back(d), "words-h3", "ink");
      y = words(d, "more", "Money sent can't be called back.", y + 8, "words-body", "quiet");
      put(d, "receipt", "check", y + 24, { title: "To Chidi Eze", text: "Kora Bank, 0123 456 789", count: "2", t1: "Amount", a1: "₦25,000", t2: "Fee", a2: "₦25", label: "Total", total: "₦25,025" });
      low(d, "send", "Send ₦25,025", { to: "money3", how: "rise" });
    }),
    screen("money3", (d) => {
      const y = put(d, "done", "sent", 96, { title: "Sent", text: "Chidi will have it in a minute" }, {}, 300);
      put(d, "transaction", "row", y + 32, { title: "Chidi Eze", text: "Just now", note: "₦25,000", way: "out", icon: "send" });
      arrive(d, ["row"]);
      low(d, "again", "Done", { to: "money1", how: "fade" }, "second");
    }),
  ];
}

/** No internet, nothing there yet, and making sure before taking something away. */
export function goneWrong(sheet: Sheetish): Part[] {
  const { screen, put, low } = maker(sheet);
  return [
    screen("wrong1", (d) => {
      const y = put(d, "banner", "offline", 56, { kind: "problem", title: "You're offline", text: "What you see may be old. We'll keep trying.", button: "", close: false });
      put(d, "empty", "nothing", y + 96, { icon: "offline", title: "No internet", text: "Check your data or Wi-Fi, then try again.", button: "" });
      low(d, "retry", "Try again", { to: "wrong2", how: "fade" });
    }),
    screen("wrong2", (d) => {
      put(d, "empty", "empty", 200, { icon: "leaf", title: "No plants yet", text: "Add your first plant and we will remind you to water it.", button: "" });
      low(d, "add", "Add a plant", { to: "wrong3", how: "slide" });
    }),
    screen("wrong3", (d) => {
      const rows = [["Basil", "Kitchen", "Friday"], ["Fern", "Bathroom", "Today"], ["Aloe", "Window", "Next week"]];
      let y = 56;
      rows.forEach(([title, text, note], i) => { y = put(d, "row", `row${i + 1}`, y + (i ? 8 : 0), { title, text, icon: "leaf", note, arrow: false }); });
      arrive(d, rows.map((_, i) => `row${i + 1}`));
      put(d, "dialog", "ask", y + 56, { title: "Remove Basil?", text: "Its reminders go too. You can add it again later.", yes: "Remove", no: "Keep it", careful: true });
      // Pressing Basil asks first.
      d.nodes!.find((n) => n.id === "row1")!.behavior = { rules: [{ when: { press: true }, then: [{ set: "ask.open", to: true }] }] };
      low(d, "start", "Start again", { to: "wrong1", how: "fade" }, "plain");
    }),
  ];
}

/** A website's home page, one long screen of sections: the top, what it does, prices, what people say, questions, the end. */
export function homePage(sheet: Sheetish): Part[] {
  const W = 1440, G = 120, { screen, put, under, words } = maker(sheet, W, 900);
  return [
    screen("home", (d) => {
      // The top: a name, a heading that writes itself in, and what to do.
      words(d, "name", "Leafy", 40, "words-h4", "ink", 200, G + 100);
      put(d, "button", "shop", 18, { text: "Shop plants", small: true }, { name: "Shop plants" }, 160, W - G - 80);
      let y = words(d, "title", "Plants that forgive a missed week", 190, "words-h1", "ink", 820, W / 2, "center");
      enliven(d, "title", ALIVE.find((a) => a.id === "word-by-word")!);
      y = words(d, "more", "Easy plants, sent to your door in Lagos, Abuja and Port Harcourt, with reminders to water them.", y + 20, "words-body", "quiet", 620, W / 2, "center");
      put(d, "button", "start", y + 24, { text: "Find your plant" }, { name: "Find your plant" }, 220, W / 2);
      // What it does: three cards that come in one after another.
      const cards: [string, string, string][] = [["leaf", "Hard to kill", "Snake plants, aloe and ferns that forgive you."], ["truck", "At your door", "Sent in two to four days, potted and ready."], ["drop", "We remind you", "A nudge when it's time to water, and how much."]];
      const cw = (W - G * 2 - 48) / 3;
      y = Math.max(...cards.map(([icon, title, text], i) => under(d, "card", `card${i + 1}`, y + 96, { icon, title, text, button: "", picture: "" }, {}, cw, G + cw / 2 + i * (cw + 24))));
      arrive(d, cards.map((_, i) => `card${i + 1}`));
      // Prices.
      y = words(d, "prices", "Choose how many", y + 120, "words-h2", "ink", 820, W / 2, "center");
      const plans: [string, string, string, string[], boolean][] = [["Start", "₦2,000", "For your first plant", ["1 plant a month", "Reminders to water"], false], ["Grow", "₦4,500", "For a home full of plants", ["Up to 30 plants", "Reminders to water", "Ask a plant doctor"], true], ["Garden", "₦9,000", "For an office or a shop", ["As many as you like", "Reminders to water", "A visit every month"], false]];
      const pw = 340;
      y = Math.max(...plans.map(([title, price, text, list, best], i) => under(d, "price-card", `plan${i + 1}`, y + 40, { title, price, per: "a month", text, badge: best ? "Most liked" : "", count: String(list.length), ...Object.fromEntries(list.map((t, j) => [`t${j + 1}`, t])), button: `Choose ${title}`, best }, {}, pw, W / 2 + (i - 1) * (pw + 32))));
      // What people say, and questions. The questions keep room for the longest answer.
      y = under(d, "quote", "said", y + 120, {}, {}, 620, W / 2);
      y = words(d, "asked", "Questions", y + 120, "words-h2", "ink", 620, W / 2, "center");
      y = under(d, "accordion", "questions", y + 8, { at: "0" }, {}, 620, W / 2);
      // The end, and the page as long as what is on it.
      y = words(d, "end", "Leafy, Lagos. Made with care for plants and the people who forget them.", y + 64, "words-caption", "quiet", 820, W / 2, "center");
      d.board.height = Math.ceil(y + 64);
    }, 3200),
  ];
}

/** Every flow the library has, each one whole screens to add and try. */
export interface Flow { id: string; name: string; about: string; icon: "screens" | "card" | "warn" | "site"; names: string[]; tries: string[]; build: (sheet: Sheetish) => Part[] }
export const FLOWS: Flow[] = [
  { id: "flow", name: "Sign up, code, welcome", about: "Make an account, check the code from an email, and get a welcome.", icon: "screens", names: FLOW_NAMES, build: (s) => signUp(s), tries: ["Press “Send my code” with nothing filled in", "Type a name, an email, then four numbers", "Type 0000 to see it go wrong"] },
  { id: "money", name: "Send money", about: "How much, from where, a last look, and sent.", icon: "card", names: ["How much", "Check it", "Sent"], build: sendMoney, tries: ["Press “Next” with nothing typed", "Type an amount, then go on", "Send it, and see it arrive in the list"] },
  { id: "trouble", name: "When things go wrong", about: "No internet, nothing there yet, and asking before taking something away.", icon: "warn", names: ["No internet", "Nothing yet", "Remove it?"], build: goneWrong, tries: ["Press “Try again”", "Add a plant, and watch the rows come in one by one", "Press Basil to be asked before it goes"] },
  { id: "home", name: "A home page", about: "A website's sections on one long page: the top, what it does, prices, what people say, questions.", icon: "site", names: ["Home"], build: homePage, tries: ["Watch the heading write itself in", "Scroll down to the prices", "Open the other questions"] },
];
