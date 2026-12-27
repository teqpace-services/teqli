<script lang="ts">
  import { asks } from "./asks.svelte";
  import { claude } from "./claude";
  import { bleedMm, unitMm } from "../../../bindings/render/print.js";
  import { flushSync, onMount, untrack } from "svelte";
  import { ALIVE, giveLife, LEAVES } from "./alive";
  import { loadTeqli, type LiveNode } from "../../../bindings/web/teqli.js";
  import { blendStyle, clippers, livePaint, liveTransform, masks, outlineSvg, restTransform, shapeSvg, themed, atRest } from "../../../bindings/web/player.js";
  import { instanceOf, outermost, putIn, resizeTo, rotateTo, setLook, settle, snapshot } from "./compose";
  import { editor } from "./editor.svelte";
  import { kindOf } from "./elements";
  import Icon from "./Icon.svelte";
  import { boxOf, clone, createNode, find, holderOf, holds, isHidden, isLocked, partsOf, type Rect, resized, snap, type TeqNode, uid, union, withParts } from "./model";
  import { type Anchor, fromBoard, parse, pointToNode, shape, type Sub, write } from "./paths";
  import { cells, marks, stops } from "./lines";
  import { panels } from "./panels.svelte";
  import { measured } from "./inspect";
  import { type Part, rectOf, wiresOf } from "./project";
  import { Preview } from "./preview";
  import { nameField, openMenu, pickAll, screenMenu } from "./screen-menu";
  import { still } from "./still";

  let host: HTMLDivElement;
  let spaceHeld = $state(false);
  let panning = $state(false);
  let dropping = $state(false);
  let band = $state<Rect | null>(null); // a box being dragged out, on the board
  let stroke = $state<[number, number, number, number] | null>(null); // a line being dragged out
  let guides = $state<{ x: number | null; y: number | null }>({ x: null, y: null });
  let pen = $state<Anchor[]>([]); // the outline being drawn with the pen, in board pixels
  let penAt = $state<[number, number] | null>(null);
  let picked = $state<[number, number] | null>(null); // the point being edited: which outline, which point
  let sizing = $state(false); // a handle is being dragged: show the numbers
  let landing = $state(""); // the frame a dragged layer would go into
  let lastAt: number[] = [0, 0];
  let alt = $state(false); // held: show the gaps around what is picked
  let guiding = $state<{ axis: "x" | "y"; at: number; gone: boolean } | null>(null); // a guide being dragged
  let wide = $state(0), high = $state(0);
  let drag: ((x: number, y: number, e: PointerEvent) => void) | null = null;
  let finish: (() => void) | null = null;

  const board = $derived(editor.doc.board);
  const nodes = $derived(editor.doc.nodes ?? []);
  const HANDLES = [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]] as const;
  const CURSORS = ["nwse-resize", "ns-resize", "nesw-resize", "ew-resize"];

  // While animating, or editing a state's look, the canvas shows what the engine works out.
  const preview = new Preview();
  let ready = $state(false);
  preview.ready.then(() => (ready = true));
  const live = $derived.by(() => {
    const state = editor.stateShown && editor.one ? { node: editor.one.id, name: editor.stateShown } : undefined;
    if (tried && !editor.animating) return tried;
    return ready && (editor.animating || state) ? preview.at(editor.doc, editor.timeline, editor.time, state) : null;
  });

  // Trying a life on: the picked layer really does it, on a copy, with a pretend pointer.
  let tried = $state.raw<(LiveNode | undefined)[] | null>(null);
  $effect(() => {
    const preset = [...ALIVE, ...LEAVES].find((a) => a.id === editor.trying), id = editor.one?.id;
    if (!preset || !id) return;
    const doc = clone($state.snapshot(editor.doc)) as typeof editor.doc, own = new Set(withParts(doc, [id]).map((n) => n.id));
    for (const n of doc.nodes!) if (n.id !== id) { delete n.behavior; delete n.tracks; }
    giveLife(doc, id, preset);
    const json = JSON.stringify(doc), look = find(doc, id)!.look, order = doc.nodes!.map((n) => own.has(n.id));
    const leaves = preset.group === "Goes away", about = preset.group === "Around people", again = preset.move?.auto && !preset.move.loop ? preset.move.seconds + 1.1 : leaves ? 2 : 0, presses = !!preset.behavior || leaves;
    let stop = false, frame = 0, scene: Awaited<ReturnType<typeof loadTeqli>> extends { load(j: string): infer S } ? S | null : never = null;
    loadTeqli().then((engine) => {
      if (stop) return;
      scene = engine.load(json);
      let last = performance.now(), t = 0, next = 0.7;
      const wide = Math.max(look.width, look.height) * 0.5 + 70;
      const tick = (now: number) => {
        if (stop) return;
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now; t += dt;
        if (again && t > again) { scene!.free(); scene = engine.load(json); t = 0; }
        if (about) scene!.setPointer(look.x + Math.cos(t * 1.5) * wide, look.y + Math.sin(t * 1.5) * wide * 0.7, true);
        if (presses && t > next) { next = t + 2.1; const [x, y] = [look.x, look.y]; if (preset.id !== "shy") { scene!.setPointer(x, y, true); scene!.pointerDown(x, y); scene!.pointerUp(x, y); } }
        scene!.step(dt); scene!.events();
        tried = order.map((on, i) => (on ? scene!.node(i) : undefined));
        frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    }, () => {});
    return () => { stop = true; cancelAnimationFrame(frame); scene?.free(); tried = null; };
  });
  /** An element's parts start in a state of their own, like a box that isn't ticked. */
  const rests = $derived(new Map(nodes.filter((n) => n.part).map((n) => [n.id, atRest(n, editor.doc.inputs)])));
  const turned = (n: TeqNode) => { const r = rests.get(n.id), k = n.look; return r ? `translate(${k.x + r.x} ${k.y + r.y}) rotate(${r.rotation}) scale(${r.scale * r.scaleX} ${r.scale * r.scaleY})` : restTransform(n); };
  const place = (n: TeqNode, i = nodes.indexOf(n)) => (live?.[i] ? liveTransform(live[i]) : turned(n));
  /** Something that comes over the screen, like a dialog, is away until it's opened. Here it is seen: faintly unless it's picked. */
  const away = (n: TeqNode) => {
    const top = find(editor.doc, n.part), kind = top?.element && kindOf(top.element.kind), name = n.id.slice(n.part!.length + 1), on = editor.selection.includes(top?.id ?? "");
    if (name === "dim") return on ? 1 : 0;
    return name === "root" || (kind?.over && name === "body") ? (on || kind?.over !== "middle" ? 1 : 0.35) : undefined;
  };
  const alpha = (n: TeqNode, i: number) => {
    if (live?.[i]) return live[i].opacity;
    let o = 1;
    for (let p: TeqNode | undefined = n, d = 0; p && d < 50; p = find(editor.doc, p.rig?.parent), d++) o *= (p.part ? away(p) : undefined) ?? rests.get(p.id)?.opacity ?? p.look.opacity ?? 1;
    return o;
  };
  const wordsOf = (n: TeqNode) => { const r = rests.get(n.id); return r && r.text !== undefined && r.text !== n.look.text ? { ...n, look: { ...n.look, text: r.text } } : n; };
  const paintOf = (n: TeqNode, seen: TeqNode) => {
    if (!n.part || !rests.get(n.id)) return;
    const r = atRest(seen, editor.doc.inputs);
    return r ? { fill: r.fill ?? "none", stroke: r.stroke ?? "none", text: r.textColor ?? seen.look.textColor ?? "#1D1B29" } : undefined;
  };
  const hidden = $derived(masks(nodes));
  const clipFrames = $derived(nodes.flatMap((n, i) => (n.clip || hidden.has(n.id) ? [i] : [])));
  const shown = $derived(editor.dark ? themed(editor.doc, "dark") : editor.doc);
  const points = $derived.by(() => { const n = find(editor.doc, editor.points); return n?.look.path ? { n, subs: parse(n.look.path) } : null; });

  let fitted = "";
  // Measured from the page's corner, so going to another screen in view doesn't count as moving.
  const view = () => `${editor.zoom} ${Math.round(editor.pan.x - (board.x ?? 0) * editor.zoom)} ${Math.round(editor.pan.y - (board.y ?? 0) * editor.zoom)}`;

  onMount(() => {
    // Keep the board fitted as the window changes, until someone zooms or pans.
    let across = 0;
    const seen = new ResizeObserver(() => {
      editor.sized(host.clientWidth, host.clientHeight);
      // Beside a chat there is a mouse: the design must not move under it when picking something brings up a bar.
      const still = claude && across === host.clientWidth && !!editor.selection.length;
      across = host.clientWidth;
      if (!fitted || (fitted === view() && !still)) fit();
    });
    seen.observe(host);
    // Svelte's wheel listeners are passive; this one has to stop the page zooming.
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = host.getBoundingClientRect();
      if (e.ctrlKey || e.metaKey) editor.zoomAt(e.clientX - r.left, e.clientY - r.top, Math.exp(-e.deltaY * 0.01));
      else editor.pan = { x: editor.pan.x - e.deltaX, y: editor.pan.y - e.deltaY };
    };
    host.addEventListener("wheel", wheel, { passive: false });
    return () => { seen.disconnect(); host.removeEventListener("wheel", wheel); };
  });

  // When a panel opens, folds or moves, the design finds the middle of what's left.
  let roomWas = "";
  $effect(() => { const now = JSON.stringify(editor.room); untrack(() => { if (now === roomWas) return; roomWas = now; if (host && fitted && fitted === view()) fit(); }); });

  export function fit() { editor.fit(host.clientWidth, host.clientHeight); fitted = view(); }
  export function zoomTo() { const b = union(editor.selected.map(boxOf)); if (b) editor.frame(b, host.clientWidth, host.clientHeight); }
  export function zoomBy(k: number) { editor.zoomAt(...editor.middle(), k); }

  function point(e: { clientX: number; clientY: number }): [number, number] {
    const r = host.getBoundingClientRect();
    return [(e.clientX - r.left - editor.pan.x) / editor.zoom, (e.clientY - r.top - editor.pan.y) / editor.zoom];
  }
  const rectFrom = (x0: number, y0: number, x: number, y: number): Rect =>
    ({ x: Math.min(x0, x), y: Math.min(y0, y), width: Math.abs(x - x0), height: Math.abs(y - y0) });

  // ---- the other screens of the page ---------------------------------------------

  /** Where a screen is, measured from the one being worked on. */
  const spot = (p: Part): Rect => { const r = rectOf(p), c = rectOf(editor.doc); return { ...r, x: r.x - c.x, y: r.y - c.y }; };
  const beside = $derived(panels.phone || !editor.many ? [] : editor.screens.filter((p) => p.board.id !== board.id));
  const inside = (r: Rect, x: number, y: number) => x >= r.x && y >= r.y && x <= r.x + r.width && y <= r.y + r.height;
  const screenAt = (x: number, y: number) => (inside({ x: 0, y: 0, width: board.width, height: board.height }, x, y) ? "" : beside.findLast((p) => inside(spot(p), x, y))?.board.id ?? "");
  /** Pressing something on another screen goes there and picks it, in the one press. */
  function cross(e: MouseEvent): Element {
    const el = e.target as Element, hit = el.closest<SVGElement>("[data-id]")?.dataset.id;
    if (!beside.length || pen.length || el.closest("[data-handle], [data-anchor], [data-link]") || (hit && editor.selection.includes(hit))) return el;
    const id = screenAt(...point(e)), tool = editor.tool;
    if (!id) return el;
    flushSync(() => { editor.go(id); editor.tool = tool; });
    return document.elementFromPoint(e.clientX, e.clientY) ?? el;
  }
  function startScreen(id: string, e: PointerEvent) {
    if (e.button || editor.naming || editor.guest) return;
    e.stopPropagation();
    flushSync(() => { if (!editor.go(id)) editor.select([]); });
    host.setPointerCapture(e.pointerId);
    const from = rectOf(editor.doc), others = beside.map(rectOf), end = editor.gesture(), z = editor.zoom;
    let moved = false;
    drag = (_x, _y, ev) => {
      let dx = (ev.clientX - e.clientX) / z, dy = (ev.clientY - e.clientY) / z;
      if (!moved && Math.hypot(dx, dy) * z < 4) return;
      moved = true;
      if (ev.shiftKey) Math.abs(dx) > Math.abs(dy) ? (dy = 0) : (dx = 0);
      const s = ev.altKey ? { dx: 0, dy: 0 } : snap({ ...from, x: from.x + dx, y: from.y + dy }, others, 6 / z);
      editor.shift(from.x + dx + s.dx, from.y + dy + s.dy);
    };
    finish = end;
  }

  let reaching = $state<{ x: number; y: number; to: string } | null>(null); // a link being dragged out
  const dotted = $derived(editor.many && !panels.phone && editor.one && editor.tool === "select" && !editor.animating && !points && !editor.busy && (!instanceOf(editor.doc, editor.one) || instanceOf(editor.doc, editor.one) === editor.one) ? editor.one : null);
  function startLink(id: string) {
    drag = (x, y) => { reaching = { x, y, to: screenAt(x, y) }; };
    finish = () => {
      const to = reaching?.to;
      if (to) editor.relink(id, { to, back: undefined });
      if (to || !reaching) editor.openLife();
      reaching = null;
    };
  }
  /** From the side of a layer that faces where it goes, curving in to the side of the screen. */
  function curve(from: Rect, to: Rect, top = 0) {
    if (to.height && Math.abs(to.x + to.width / 2 - from.x) > to.width * 2) { // past another screen: over the top, not through it
      const x = from.x + from.width / 2, tx = to.x + to.width / 2, up = Math.min(top, to.y) - 150, s = 7 / editor.zoom;
      return { x, y: from.y, d: `M${x} ${from.y}C${x} ${up} ${tx} ${up} ${tx} ${to.y - s}`, tip: `M${tx - s} ${to.y - s * 1.5}L${tx} ${to.y}L${tx + s} ${to.y - s * 1.5}` };
    }
    const ahead = to.x + to.width / 2 > from.x + from.width / 2, over = to.x < from.x + from.width && to.x + to.width > from.x;
    const x = ahead || over ? from.x + from.width : from.x, y = from.y + from.height / 2;
    const tx = ahead && !over ? to.x : to.x + to.width, ty = Math.max(to.y + Math.min(40, to.height / 2), Math.min(to.y + to.height - Math.min(40, to.height / 2), y));
    const pull = Math.max(40, Math.min(220, Math.abs(tx - x) * 0.5)), a = ahead || over ? 1 : -1, b = ahead && !over ? -1 : 1, s = 7 / editor.zoom;
    return { x, y, d: `M${x} ${y}C${x + pull * a} ${y} ${tx + pull * b} ${ty} ${tx + s * b} ${ty}`, tip: `M${tx + s * 1.5 * b} ${ty - s}L${tx} ${ty}L${tx + s * 1.5 * b} ${ty + s}` };
  }
  const wires = $derived.by(() => {
    if (!editor.many || panels.phone) return [];
    return wiresOf([...beside, editor.doc]).filter((w) => w.node.look.opacity !== 0).map((w) => {
      const at = spot(editor.part(w.from)), b = boxOf(w.node), box = { ...b, x: b.x + at.x, y: b.y + at.y };
      const to = w.link.to ? editor.part(w.link.to) : undefined, near = to && editor.page?.screens.includes(w.link.to!);
      return { key: `${w.from} ${w.node.id}`, mine: w.from === board.id, picked: editor.selection.includes(w.node.id) && w.from === board.id, box, line: near ? curve(box, spot(to), at.y) : null, far: to && !near ? `${editor.pageOf(w.link.to!)?.name}: ${editor.nameOf(w.link.to!)}` : "" };
    });
  });
  const last = $derived(panels.phone ? null : editor.screens.map(spot).reduce((a, b) => (b.x + b.width > a.x + a.width ? b : a)));

  /** The very layer at a point, inside groups and elements too. */
  function under(e: { clientX: number; clientY: number }): string | undefined {
    const [x, y] = point(e), all = document.elementsFromPoint(e.clientX, e.clientY).flatMap((x) => x.closest<SVGElement>(".stage [data-id]")?.dataset.id ?? []);
    // The empty middle of an outline, like a border round the page, is not what somebody means.
    const id = all.find((id) => {
      const n = find(editor.doc, id);
      if (!n || (n.type !== "rect" && n.type !== "ellipse") || n.element || n.look.gradient || n.look.text || (n.look.fill && !/^(none|transparent)$/.test(n.look.fill))) return true;
      const [lx, ly] = pointToNode(n.look, x, y), near = (n.look.strokeWidth ?? 1) + 6 / editor.zoom, w = n.look.width / 2 - near, h = n.look.height / 2 - near;
      return w <= 0 || h <= 0 || (n.type === "ellipse" ? Math.hypot(lx / w, ly / h) > 1 : Math.abs(lx) > w || Math.abs(ly) > h);
    });
    if (!id || !find(editor.doc, id)?.element) return id;
    return nodes.findLast((n) => { const [lx, ly] = pointToNode(n.look, x, y); return n.part === id && n.type !== "group" && Math.abs(lx) <= n.look.width / 2 && Math.abs(ly) <= n.look.height / 2 && !isHidden(editor.doc, n); })?.id ?? id;
  }

  function down(e: PointerEvent) {
    if (e.button > 1 || drag) return;
    (document.activeElement as HTMLElement | null)?.blur?.(); // commit any field being typed in
    host.setPointerCapture(e.pointerId);
    editor.hover = "";
    lastAt = [e.clientX, e.clientY];
    if (editor.guest && !e.button && !spaceHeld) { // picking shows its values; dragging still moves the view
      const hit = document.elementsFromPoint(e.clientX, e.clientY).map((x) => x.closest<SVGElement>("[data-id]")?.dataset.id).find(Boolean), from = [e.clientX, e.clientY];
      startPan(e);
      const end = finish!;
      finish = () => { end(); if (Math.hypot(lastAt[0] - from[0], lastAt[1] - from[1]) < 4) editor.select(hit ? [e.metaKey || e.ctrlKey ? hit : editor.pick(hit)] : []); };
      return;
    }
    if (asks.on && !e.button && !spaceHeld) { // a press comments on what is there; dragging moves the view
      const from = [e.clientX, e.clientY];
      cross(e);
      startPan(e);
      const end = finish!;
      finish = () => { end(); if (Math.hypot(lastAt[0] - from[0], lastAt[1] - from[1]) < 4) asks.put(under(e), ...point(e)); };
      return;
    }
    if (e.button === 1 || spaceHeld || editor.tool === "hand") return startPan(e);
    const line = (e.target as Element).closest<SVGElement>("[data-guide]")?.dataset.guide?.split(" ");
    if (line && !e.button) return startGuide(line[0] as "x" | "y", +line[1], e);
    const el = cross(e), [x0, y0] = point(e);
    if (editor.tool === "pen") return startPen(x0, y0, e);
    if (editor.tool === "line" || editor.tool === "arrow") return startLine(x0, y0);
    if (editor.tool !== "select") return startDraw(x0, y0);
    const wire = el.closest<SVGElement>("[data-link]")?.dataset.link;
    if (wire) return startLink(wire);
    const anchor = el.closest<SVGElement>("[data-anchor]")?.dataset.anchor;
    if (anchor) return startPoint(anchor);
    const handle = el.closest<SVGElement>("[data-handle]")?.dataset.handle;
    if (handle === "rotate") return startRotate();
    if (handle) return startResize(+handle, x0, y0);
    const hit = el.closest<SVGElement>("[data-id]")?.dataset.id;
    if (editor.points) {
      if (hit === editor.points) return addPoint(x0, y0);
      editor.points = "";
      picked = null;
    }
    if (!hit) {
      if (!e.shiftKey) editor.inside = "";
      return startBand(x0, y0, e.shiftKey);
    }
    // Clicking outside the group being worked in leaves it.
    if (editor.inside && !withParts(editor.doc, [editor.inside]).some((n) => n.id === hit)) editor.inside = "";
    const id = e.metaKey || e.ctrlKey ? hit : editor.pick(hit);
    if (e.shiftKey) return editor.select([id], true);
    if (!editor.selection.includes(id)) editor.select([id]);
    startMove(x0, y0);
  }

  function startPan(e: PointerEvent) {
    const from = { x: editor.pan.x - e.clientX, y: editor.pan.y - e.clientY };
    panning = true;
    drag = (_x, _y, ev) => (editor.pan = { x: from.x + ev.clientX, y: from.y + ev.clientY });
    finish = () => (panning = false);
  }

  // ---- rulers and guides ----------------------------------------------------------

  const RULER = 11; // as thick as the space round the panels
  const ruled = $derived(editor.rulers && !editor.simple && !editor.guest && !panels.phone);
  const lined = $derived(editor.aids && !editor.simple && !editor.guest);
  /** Pulled out of a ruler, or moved. Back on the ruler it is gone. */
  function startGuide(axis: "x" | "y", i: number, e: PointerEvent) {
    const end = editor.gesture(), box = host.getBoundingClientRect(), old = $state.snapshot(editor.doc.board.guides) ?? {}, rest = (old[axis] ?? []).filter((_, j) => j !== i);
    editor.aids = true;
    const put = (list: number[]) => { const next = { ...old, [axis]: list }; for (const k of ["x", "y"] as const) if (!next[k]?.length) delete next[k]; if (next.x || next.y) editor.doc.board.guides = next; else delete editor.doc.board.guides; };
    const to = (x: number, y: number, ev: PointerEvent) => {
      const at = Math.round(axis === "x" ? x : y), gone = axis === "x" ? ev.clientX - box.left < RULER : ev.clientY - box.top < RULER;
      guiding = { axis, at, gone };
      put(gone ? rest : [...rest, at]);
    };
    if (i < 0) to(...point(e), e);
    drag = to;
    finish = () => { guiding = null; end(); };
  }

  // ---- drawing ----------------------------------------------------------------

  /** The front frame at a point: where something new, or something dropped, belongs. */
  function frameAt(x: number, y: number, not: Set<string> = new Set()): string {
    for (let i = nodes.length - 1; i >= 0; i--) {
      const n = nodes[i];
      if (n.type !== "frame" || n.element || not.has(n.id) || instanceOf(editor.doc, n)) continue;
      const [lx, ly] = pointToNode(n.look, x, y);
      if (Math.abs(lx) <= n.look.width / 2 && Math.abs(ly) <= n.look.height / 2) return n.id;
    }
    return "";
  }

  function startDraw(x0: number, y0: number) {
    const tool = editor.tool as "rect" | "ellipse" | "text" | "frame" | "polygon" | "star";
    band = rectFrom(x0, y0, x0, y0);
    drag = (x, y, e) => {
      if (e.shiftKey) {
        const s = Math.max(Math.abs(x - x0), Math.abs(y - y0));
        x = x0 + Math.sign(x - x0) * s; y = y0 + Math.sign(y - y0) * s;
      }
      band = rectFrom(x0, y0, x, y);
    };
    finish = () => {
      let box = band!;
      const clicked = box.width < 4 || box.height < 4;
      if (clicked) { // a click, not a drag: use a sensible size
        const [w, h] = { rect: [160, 52], text: [120, 36], frame: [320, 200], ellipse: [140, 140], polygon: [140, 140], star: [140, 140] }[tool];
        box = { x: x0 - w / 2, y: y0 - h / 2, width: w, height: h };
      }
      let node: TeqNode;
      if (tool === "polygon" || tool === "star") {
        node = createNode(editor.doc, "path", box);
        node.name = tool === "star" ? "Star" : "Polygon";
        node.look.path = shape(tool, node.look.width, node.look.height);
        node.look.join = "round";
      } else node = createNode(editor.doc, tool, box);
      if (tool === "text" && !clicked && box.width > 40) node.look.wrap = true;
      if (tool === "frame") node.clip = true;
      editor.add(node, frameAt(x0, y0) || editor.inside);
      editor.tool = "select";
      if (tool === "text") editor.write(true);
    };
  }

  function startLine(x0: number, y0: number) {
    const kind = editor.tool as "line" | "arrow";
    stroke = [x0, y0, x0, y0];
    drag = (x, y, e) => {
      if (e.shiftKey) { // steps of 45°
        const a = Math.round(Math.atan2(y - y0, x - x0) / (Math.PI / 4)) * (Math.PI / 4), l = Math.hypot(x - x0, y - y0);
        x = x0 + Math.cos(a) * l; y = y0 + Math.sin(a) * l;
      }
      stroke = [x0, y0, x, y];
    };
    finish = () => {
      let [, , x1, y1] = stroke!;
      stroke = null;
      if (Math.hypot(x1 - x0, y1 - y0) < 4) { x1 = x0 + 140; y1 = y0; }
      const width = Math.round(Math.hypot(x1 - x0, y1 - y0)), height = kind === "arrow" ? 24 : 1;
      const rotation = Math.round((Math.atan2(y1 - y0, x1 - x0) * 180) / Math.PI);
      editor.add({
        id: uid(), type: "path", name: kind === "arrow" ? "Arrow" : "Line",
        look: { x: Math.round((x0 + x1) / 2), y: Math.round((y0 + y1) / 2), width, height, ...(rotation ? { rotation } : {}), path: shape(kind, width, height), stroke: "#011B33", strokeWidth: 4, cap: "round", join: "round" },
      }, frameAt(x0, y0) || editor.inside);
      editor.tool = "select";
    };
  }

  function startPen(x0: number, y0: number, e: PointerEvent) {
    const reach = 8 / editor.zoom, last = pen.at(-1);
    if (pen.length > 1 && Math.hypot(pen[0].x - x0, pen[0].y - y0) < reach) return endPen(true);
    if (last && e.detail > 1 && Math.hypot(last.x - x0, last.y - y0) < reach) return endPen(false);
    if (last && e.shiftKey) Math.abs(x0 - last.x) > Math.abs(y0 - last.y) ? (y0 = last.y) : (x0 = last.x);
    pen.push({ x: Math.round(x0), y: Math.round(y0) });
    const p = pen.at(-1)!;
    drag = (x, y) => {
      const dx = Math.round(x - p.x), dy = Math.round(y - p.y);
      if (Math.hypot(dx, dy) < reach / 2) { delete p.in; delete p.out; } else { p.out = [dx, dy]; p.in = [-dx, -dy]; }
    };
  }
  export function endPen(closed = false) {
    const drawn = clone(pen);
    pen = [];
    penAt = null;
    editor.tool = "select";
    if (drawn.length < 2) return;
    editor.add({
      id: uid(), type: "path", name: closed ? "Shape" : "Line",
      look: { ...fromBoard(write([{ points: drawn, closed }])), ...(closed ? { fill: "#2E7D5B" } : { stroke: "#011B33", strokeWidth: 4, cap: "round", join: "round" }) } as TeqNode["look"],
    });
  }
  export const drawing = () => pen.length > 0;

  // ---- editing points ------------------------------------------------------------

  const reshape = (subs: Sub[]) => { const n = find(editor.doc, editor.points); if (n) n.look.path = write(subs); };

  function startPoint(key: string) {
    const [what, s, i] = key.split(" "), si = +s, pi = +i, n = points!.n;
    picked = [si, pi];
    const end = editor.gesture();
    drag = (x, y, e) => {
      const now = find(editor.doc, editor.points);
      if (!now) return;
      const [lx, ly] = pointToNode(n.look, x, y), subs = parse(now.look.path!), p = subs[si]?.points[pi];
      if (!p) return;
      if (what === "p") { p.x = lx; p.y = ly; }
      else {
        const to: [number, number] = [lx - p.x, ly - p.y], other = what === "in" ? "out" : "in";
        p[what as "in" | "out"] = to;
        // The two handles stay in line unless Alt is held.
        if (p[other] && !e.altKey) { const l = Math.hypot(...p[other]!), m = Math.hypot(...to) || 1; p[other] = [(-to[0] / m) * l, (-to[1] / m) * l]; }
      }
      reshape(subs);
    };
    finish = () => { const now = find(editor.doc, editor.points); if (now) editor.setPath(now.id, now.look.path!); end(); };
  }

  /** Between curved and sharp. */
  function toggleSmooth(si: number, pi: number) {
    const { n, subs } = points!, s = subs[si], p = s.points[pi], l = s.points.length;
    if (p.in || p.out) { delete p.in; delete p.out; }
    else {
      const a = s.points[(pi - 1 + l) % l], b = s.points[(pi + 1) % l], dx = (b.x - a.x) / 6, dy = (b.y - a.y) / 6;
      p.out = [dx, dy]; p.in = [-dx, -dy];
    }
    editor.change(() => editor.setPath(n.id, write(subs)));
  }

  function addPoint(x: number, y: number) {
    const { n, subs } = points!, [px, py] = pointToNode(n.look, x, y);
    let best = { by: 10 / editor.zoom, s: 0, i: 0, t: 0 };
    const at = (a: Anchor, b: Anchor, t: number) => {
      const u = 1 - t, c = [[a.x, a.y], [a.x + (a.out?.[0] ?? 0), a.y + (a.out?.[1] ?? 0)], [b.x + (b.in?.[0] ?? 0), b.y + (b.in?.[1] ?? 0)], [b.x, b.y]];
      return [0, 1].map((k) => u ** 3 * c[0][k] + 3 * u * u * t * c[1][k] + 3 * u * t * t * c[2][k] + t ** 3 * c[3][k]);
    };
    subs.forEach((s, si) => s.points.forEach((a, i) => {
      const b = s.points[i + 1] ?? (s.closed ? s.points[0] : null);
      if (!b) return;
      for (let k = 1; k < 60; k++) {
        const [cx, cy] = at(a, b, k / 60), by = Math.hypot(cx - px, cy - py);
        if (by < best.by) best = { by, s: si, i, t: k / 60 };
      }
    }));
    if (!best.t) { picked = null; return; }
    const s = subs[best.s], a = s.points[best.i], b = s.points[best.i + 1] ?? s.points[0], t = best.t;
    const [mx, my] = at(a, b, t), p: Anchor = { x: mx, y: my };
    if (a.out || b.in) { // split the curve so its shape doesn't change
      const mix = (p: number[], q: number[]) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
      const p0 = [a.x, a.y], p1 = [a.x + (a.out?.[0] ?? 0), a.y + (a.out?.[1] ?? 0)], p2 = [b.x + (b.in?.[0] ?? 0), b.y + (b.in?.[1] ?? 0)], p3 = [b.x, b.y];
      const q0 = mix(p0, p1), q1 = mix(p1, p2), q2 = mix(p2, p3), r0 = mix(q0, q1), r1 = mix(q1, q2);
      a.out = [q0[0] - a.x, q0[1] - a.y]; b.in = [q2[0] - b.x, q2[1] - b.y];
      p.in = [r0[0] - mx, r0[1] - my]; p.out = [r1[0] - mx, r1[1] - my];
    }
    s.points.splice(best.i + 1, 0, p);
    editor.change(() => editor.setPath(n.id, write(subs)));
    picked = [best.s, best.i + 1];
  }

  /** Delete the picked point. Returns false if there isn't one. */
  export function deletePoint() {
    if (!points || !picked) return false;
    const { n, subs } = points, s = subs[picked[0]];
    s?.points.splice(picked[1], 1);
    const left = subs.filter((x) => x.points.length > 1);
    picked = null;
    if (left.length) editor.change(() => editor.setPath(n.id, write(left)));
    else { editor.points = ""; editor.remove(); }
    return true;
  }

  // ---- selecting and moving ---------------------------------------------------------

  function startBand(x0: number, y0: number, add: boolean) {
    const kept = add ? [...editor.selection] : [];
    editor.select(kept);
    drag = (x, y) => {
      band = rectFrom(x0, y0, x, y);
      const b = band;
      const hit = nodes.filter((n) => {
        const holder = holderOf(editor.doc, n)?.id ?? "";
        if (n.part || holder !== editor.inside || isLocked(editor.doc, n) || isHidden(editor.doc, n)) return false;
        const o = boxOf(n);
        // A frame is picked when the box starts outside it and reaches it; its contents aren't.
        return o.x < b.x + b.width && o.x + o.width > b.x && o.y < b.y + b.height && o.y + o.height > b.y;
      });
      editor.select([...new Set([...kept, ...hit.map((n) => n.id)])]);
    };
  }

  function startMove(x0: number, y0: number) {
    if (editor.selection.some((id) => { const n = find(editor.doc, id), i = instanceOf(editor.doc, n); return i && i !== n; })) return;
    if (editor.animating) return startKeyMove(x0, y0);
    const end = editor.gesture();
    let over = "";
    const tops = outermost(editor.doc, editor.selection), ids = tops.map((n) => n.id);
    const from = new Map(withParts(editor.doc, ids).map((n) => [n.id, { x: n.look.x, y: n.look.y }]));
    const start = union(tops.map(boxOf))!, holder = holderOf(editor.doc, tops[0]);
    const others = [
      { x: 0, y: 0, width: board.width, height: board.height },
      ...(lined ? stops(editor.doc) : []),
      ...nodes.filter((n) => !from.has(n.id) && !n.part && (holderOf(editor.doc, n) === holder || n === holder)).map(boxOf),
    ];
    // Parts stuck on something that isn't a group or frame, like eyes, stay stuck to it.
    const free = tops.every((n) => !n.rig || holds(find(editor.doc, n.rig.parent)));
    let moved = false, at: [number, number] = [x0, y0];
    drag = (x, y, e) => {
      let dx = x - x0, dy = y - y0;
      if (!moved && Math.hypot(dx, dy) * editor.zoom < 3) return;
      moved = true;
      at = [x, y];
      if (e.shiftKey) Math.abs(dx) > Math.abs(dy) ? (dy = 0) : (dx = 0);
      dx = Math.round(dx); dy = Math.round(dy);
      if (!e.altKey) {
        const s = snap({ ...start, x: start.x + dx, y: start.y + dy }, others, 6 / editor.zoom);
        dx += s.dx; dy += s.dy;
        guides = { x: s.guideX, y: s.guideY };
      } else guides = { x: null, y: null };
      for (const n of editor.doc.nodes ?? []) {
        const f = from.get(n.id);
        if (f) { n.look.x = f.x + dx; n.look.y = f.y + dy; }
      }
      over = free ? screenAt(x, y) : "";
      landing = free ? frameAt(x, y, new Set(from.keys())) : "";
    };
    finish = () => {
      guides = { x: null, y: null };
      if (moved && over) editor.carry(ids, over);
      else if (moved && free && holder?.type !== "group") {
        if ((holder?.id ?? "") !== landing) {
          putIn(editor.doc, ids, landing || undefined);
          if (editor.inside) editor.inside = landing;
        }
        const now = find(editor.doc, landing);
        if (now?.layout && !tops[0].pin?.free) reorderBy(now, ids, at);
      }
      landing = "";
      end();
    };
  }

  /** In an auto-layout, where a part is dropped decides its place in line. */
  function reorderBy(frame: TeqNode, ids: string[], at: [number, number]) {
    const d = editor.doc, row = frame.layout!.direction === "row", [px, py] = pointToNode(frame.look, ...at);
    const before = partsOf(d, frame.id).filter((n) => !ids.includes(n.id)).find((n) => {
      const [x, y] = pointToNode(frame.look, n.look.x, n.look.y);
      return row ? (frame.layout!.wrap ? py < y - n.look.height / 2 || (Math.abs(py - y) <= n.look.height / 2 && px < x) : px < x) : py < y;
    });
    const moving = withParts(d, ids), rest = d.nodes!.filter((n) => !moving.includes(n));
    const i = before ? rest.indexOf(before) : rest.findLastIndex((n) => withParts(d, [frame.id]).includes(n)) + 1;
    d.nodes = [...rest.slice(0, i), ...moving, ...rest.slice(i)];
  }

  function startKeyMove(x0: number, y0: number) {
    const tops = outermost(editor.doc, editor.selection), from = tops.map((n) => ({ id: n.id, x: editor.now(n, "x") as number, y: editor.now(n, "y") as number }));
    const keys = editor.keying();
    drag = (x, y) => {
      const dx = Math.round(x - x0), dy = Math.round(y - y0);
      if (Math.hypot(x - x0, y - y0) * editor.zoom < 3) return;
      for (const f of from) { keys.set(f.id, "x", f.x + dx); keys.set(f.id, "y", f.y + dy); }
    };
    finish = keys.end;
  }

  function startResize(i: number, x0: number, y0: number) {
    const node = editor.one;
    if (!node || editor.locked(node.id)) return;
    const end = editor.gesture(), from = snapshot(editor.doc, node.id), [hx, hy] = HANDLES[i];
    drag = (x, y, e) => {
      sizing = true;
      const to = resized(from[0].look, hx, hy, x - x0, y - y0, e.shiftKey), now = find(editor.doc, node.id)!;
      if (now.element) {
        now.element.props = { ...now.element.props, ...("hug" in now.element.props ? { hug: false } : {}) };
        now.look.width = Math.max(24, to.width!); now.look.x = to.x!; now.look.y = from[0].look.y;
        return settle(editor.doc);
      }
      if (now.type === "text" && hx) now.look.wrap = true; // it has a width of its own from here on
      if (now.layout) now.layout.hug = false;
      if (now.instance) {
        setLook(editor.doc, [node.id], { width: to.width, height: to.height });
        now.look.x = to.x!; now.look.y = to.y!;
      } else resizeTo(editor.doc, from, to as Rect);
      settle(editor.doc);
    };
    finish = end;
  }

  function startRotate() {
    const node = editor.one;
    if (!node || editor.locked(node.id)) return;
    const { x: cx, y: cy } = node.look, id = node.id;
    const angle = (x: number, y: number, e: PointerEvent) => {
      let deg = (Math.atan2(y - cy, x - cx) * 180) / Math.PI + 90;
      deg = e.shiftKey ? Math.round(deg / 15) * 15 : Math.round(deg);
      return ((deg + 540) % 360) - 180;
    };
    if (editor.animating) {
      const rest = node.look.rotation ?? 0, keys = editor.keying();
      drag = (x, y, e) => {
        // Keep going round instead of jumping back at half a turn.
        const was = editor.now(find(editor.doc, id)!, "rotation") as number, to = angle(x, y, e) - rest;
        keys.set(id, "rotation", to + Math.round((was - to) / 360) * 360);
      };
      finish = keys.end;
      return;
    }
    const end = editor.gesture();
    drag = (x, y, e) => { rotateTo(editor.doc, id, angle(x, y, e)); settle(editor.doc); };
    finish = end;
  }

  function move(e: PointerEvent) {
    lastAt = [e.clientX, e.clientY]; alt = e.altKey;
    const [x, y] = point(e);
    if (editor.tool === "pen" && pen.length && !drag) penAt = [x, y];
    if (drag) { drag(x, y, e); if (!panning) editor.busy = true; }
    if (drag || e.pointerType === "touch") return;
    if (asks.on) { const id = under(e) ?? "", n = find(editor.doc, id); return void (editor.hover = n?.part ?? id); }
    const hit = (editor.tool === "select" || editor.guest) && !editor.points ? (e.target as Element).closest<SVGElement>("[data-id]")?.dataset.id : "";
    const over = !hit ? "" : e.metaKey || e.ctrlKey ? hit : editor.pick(hit);
    if (over !== editor.hover) editor.hover = over;
  }

  /** A right click: pick what's there, unless it's already picked, and show what can be done with it. */
  function menu(e: MouseEvent) {
    e.preventDefault();
    if (pen.length || drag || editor.guest) return;
    const name = (e.target as Element).closest<HTMLElement>("[data-screen]")?.dataset.screen;
    if (name) return openMenu(e, screenMenu(name));
    const el = cross(e), [x, y] = point(e), hit = el.closest<SVGElement>("[data-id]")?.dataset.id;
    const under = [...nodes].reverse().filter((n) => {
      const [lx, ly] = pointToNode(n.look, x, y);
      return Math.abs(lx) <= n.look.width / 2 && Math.abs(ly) <= n.look.height / 2 && !n.part && !isHidden(editor.doc, n);
    }).map((n) => n.id);
    const id = hit && editor.pick(hit);
    if (!id) editor.select([]);
    else if (!editor.selection.includes(id) && !editor.selection.includes(hit)) editor.select([id]);
    editor.menuAt = { x: e.clientX, y: e.clientY, under, on: [x, y] };
  }
  /** Where a point on the board is on the screen. */
  const onScreen = (x: number, y: number) => [x * editor.zoom + editor.pan.x, y * editor.zoom + editor.pan.y];
  const around = $derived(editor.animating ? null : union(editor.selected.map(boxOf)));
  const hovered = $derived(editor.hover && !editor.selection.includes(editor.hover) ? find(editor.doc, editor.hover) : undefined);
  const spaces = $derived(alt && editor.one && !editor.busy && !editor.animating && !points ? measured(editor.doc, editor.one, editor.hover) : []);
  const frames = $derived(editor.simple ? [] : nodes.filter((n) => n.type === "frame" && !n.rig && !n.look.rotation && !n.element && !isHidden(editor.doc, n)));
  function up() {
    const done = finish;
    drag = finish = null;
    editor.busy = sizing = false;
    done?.();
    band = null;
  }

  function doubleClick(e: MouseEvent) {
    if (editor.guest || asks.on) return;
    const el = document.elementFromPoint(e.clientX, e.clientY), name = el?.closest<HTMLElement>("[data-screen]")?.dataset.screen;
    if (name) return void (editor.naming = name);
    const anchor = el?.closest<SVGElement>("[data-anchor]")?.dataset.anchor?.split(" ");
    if (anchor?.[0] === "p") return toggleSmooth(+anchor[1], +anchor[2]);
    const id = el?.closest<SVGElement>("[data-id]")?.dataset.id;
    if (!id || editor.tool !== "select") return;
    if (editor.enter(id)) return;
    if (find(editor.doc, id)?.type === "path" && !find(editor.doc, id)?.part && editor.points !== id) return void editor.editPoints(id);
    editor.write();
  }

  async function drop(e: DragEvent) {
    e.preventDefault();
    dropping = false;
    const made = kindOf(e.dataTransfer?.getData("text/x-teqli-element") ?? "");
    const to = screenAt(...point(e));
    if (to) editor.go(to);
    const [x, y] = point(e);
    if (made) { const free = !made.over && x > 0 && y > 0 && x < editor.doc.board.width && y < editor.doc.board.height; return void editor.insertElement(made, free ? { x: Math.round(x), y: Math.round(y), holder: frameAt(x, y) } : {}); }
    try { await editor.addFiles(e.dataTransfer?.files ?? [], { x: Math.round(x), y: Math.round(y) }); }
    catch (err) { editor.say(err instanceof Error ? err.message : String(err)); }
  }

  function typing(e: KeyboardEvent) {
    return (e.target as HTMLElement).closest?.("input, textarea, select, button");
  }
  const penPath = $derived(write([{ points: penAt ? [...pen, { x: penAt[0], y: penAt[1] }] : pen, closed: false }]));
  $effect(() => { if (editor.tool !== "pen" && pen.length) pen = []; });
</script>

<svelte:window
  onkeydown={(e) => { if (e.code === "Space" && !typing(e) && !editor.playing) { e.preventDefault(); spaceHeld = true; } if (e.key === "Alt") alt = true; }}
  onkeyup={(e) => { if (e.code === "Space") spaceHeld = false; if (e.key === "Alt") alt = false; }}
  onblur={() => (spaceHeld = alt = false)}
/>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
  class="stage" class:drawing={editor.tool !== "select"} class:asking={asks.on} class:hand={spaceHeld || editor.tool === "hand"} class:panning class:dropping
  bind:this={host} bind:clientWidth={wide} bind:clientHeight={high} onpointerdown={down} onpointermove={move} onpointerup={up} onpointercancel={up} ondblclick={doubleClick} oncontextmenu={menu} onpointerleave={() => (editor.hover = "")}
  ondragover={(e) => { e.preventDefault(); dropping = true; }} ondragleave={() => (dropping = false)} ondrop={drop}
>
  <svg width="100%" height="100%" role="group" aria-label="Canvas">
    <g transform="translate({editor.pan.x} {editor.pan.y}) scale({editor.zoom})">
      {#each beside as p (p.board.id)}{@const r = spot(p)}
        <g class="other" transform="translate({r.x} {r.y})"><rect class="sheet" width={r.width} height={r.height} />{@html still(p)}</g>
      {/each}
      <rect class="paper" width={board.width} height={board.height} fill={shown.board.background ?? "#ffffff"} />
      <defs>
        {#each clipFrames as i (nodes[i].id)}
          {@const around = clippers(nodes, i).at(-1)}
          <clipPath id="clip{i}" clip-path={around === undefined ? undefined : `url(#clip${around})`}>{@html outlineSvg(nodes[i], `transform="${place(nodes[i], i)}"`)}</clipPath>
        {/each}
      </defs>
      {#each nodes as n, i (n.id)}
        {@const clip = clipFrames.length ? clippers(nodes, i).at(-1) : undefined}
        {#if n.type !== "group"}
          {@const soft = hidden.has(n.id) ? 0 : Math.min(100, Math.max(0, n.look.backBlur ?? 0))}
          {#if soft}
            <defs>
              <clipPath id="back{i}">{@html outlineSvg(n, `transform="${place(n, i)}"`)}</clipPath>
              <filter id="soft{i}" filterUnits="userSpaceOnUse" x={-soft * 3} y={-soft * 3} width={board.width + soft * 6} height={board.height + soft * 6} color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation={soft} edgeMode="duplicate" /></filter>
            </defs>
            <g class="behind" clip-path={clip === undefined ? undefined : `url(#clip${clip})`} opacity={alpha(n, i)}><g clip-path="url(#back{i})"><g filter="url(#soft{i})">
              <rect x={-soft * 3} y={-soft * 3} width={board.width + soft * 6} height={board.height + soft * 6} fill={shown.board.background ?? "#ffffff"} />
              {#each nodes.slice(0, i) as m, j (m.id)}{#if m.type !== "group"}<use href="#layer{j}" />{/if}{/each}
            </g></g></g>
          {/if}
          <g id="layer{i}" style={blendStyle(n.look).slice(8, -1) || undefined} clip-path={clip === undefined ? undefined : `url(#clip${clip})`}>
            <g data-id={n.part ?? n.id} class:through={isLocked(editor.doc, n) || !alpha(n, i)} class:locked={isLocked(editor.doc, n) && !!alpha(n, i)} transform={place(n, i)} opacity={alpha(n, i)}>
              {#if n.type !== "path"}<rect x={-n.look.width / 2} y={-n.look.height / 2} width={n.look.width} height={n.look.height} fill="transparent" />
              {:else if n.look.stroke}<path d={n.look.path} fill="none" stroke="transparent" stroke-width={Math.max(n.look.strokeWidth ?? 1, 12 / editor.zoom)} />{/if}
              {#if !hidden.has(n.id)}{@html shapeSvg(wordsOf(shown.nodes![i]), shown, live?.[i] && !editor.dark ? livePaint(live[i]) : paintOf(n, shown.nodes![i]))}{/if}
            </g>
          </g>
        {/if}
      {/each}

      {#each [find(editor.doc, editor.inside), find(editor.doc, landing)] as n}
        {#if n}<rect class="inside" transform={place(n)} x={-n.look.width / 2} y={-n.look.height / 2} width={n.look.width} height={n.look.height} stroke-width={1.5 / editor.zoom} stroke-dasharray="{5 / editor.zoom} {4 / editor.zoom}" />{/if}
      {/each}

      {#if beside.length}<rect class="current" class:soft={editor.selection.length} width={board.width} height={board.height} stroke-width={2 / editor.zoom} />{/if}
      {#if board.scroll}<line class="fold" x2={board.width} y1={board.scroll} y2={board.scroll} stroke-width={1.5 / editor.zoom} stroke-dasharray="{6 / editor.zoom} {5 / editor.zoom}" />{/if}
      {#each wires as w (w.key)}{#if w.line}<g class="wire" class:quiet={!w.mine || (editor.selection.length && !w.picked)}><circle cx={w.line.x} cy={w.line.y} r={4.5 / editor.zoom} /><path d="{w.line.d}{w.line.tip}" stroke-width={2 / editor.zoom} /></g>
        {:else}<g class="wire" class:quiet={!w.mine}><circle cx={w.box.x + w.box.width} cy={w.box.y + w.box.height / 2} r={4.5 / editor.zoom} /></g>{/if}{/each}

      {#if hovered}<rect class="hovered" transform={place(hovered)} x={-hovered.look.width / 2} y={-hovered.look.height / 2} width={hovered.look.width} height={hovered.look.height} stroke-width={2 / editor.zoom} />{/if}
      {#each editor.selected as n (n.id)}
        {@const z = editor.zoom}
        <g transform={place(n)} class="marks" class:component={!!n.component || !!instanceOf(editor.doc, n)}>
          {#if points?.n.id === n.id}
            <path d={n.look.path} stroke-width={1.5 / z} pointer-events="none" />
            {#each points.subs as s, si}{#each s.points as p, pi}
              {@const on = picked?.[0] === si && picked[1] === pi}
              {#if on}
                {#each ["in", "out"] as const as k}{#if p[k]}
                  <line x1={p.x} y1={p.y} x2={p.x + p[k]![0]} y2={p.y + p[k]![1]} stroke-width={1 / z} />
                  <circle class="handle" data-anchor="{k} {si} {pi}" cx={p.x + p[k]![0]} cy={p.y + p[k]![1]} r={4 / z} stroke-width={1.5 / z} />
                {/if}{/each}
              {/if}
              <rect class="handle" class:on data-anchor="p {si} {pi}" x={p.x - 4 / z} y={p.y - 4 / z} width={8 / z} height={8 / z} rx={p.in || p.out ? 4 / z : 0} stroke-width={1.5 / z} />
            {/each}{/each}
          {:else}
            <rect class="box" x={-n.look.width / 2} y={-n.look.height / 2} width={n.look.width} height={n.look.height} stroke-width={1.5 / z} />
            {#if n.rig && !holderOf(editor.doc, n) && find(editor.doc, n.rig.parent)}<circle r={3 / z} class="pin" />{/if}
            {#if editor.one && !editor.guest}
              <line y1={-n.look.height / 2} y2={-n.look.height / 2 - 22 / z} stroke-width={1.5 / z} />
              <circle class="handle" data-handle="rotate" style:cursor="grab" cy={-n.look.height / 2 - 22 / z} r={5 / z} stroke-width={1.5 / z} />
              {#if !editor.animating}{#each HANDLES as [hx, hy], i}
                {#if (!n.element || !hy) && (hx || n.look.width * z > 34) && (hy || n.look.height * z > 34)}<rect class="handle" data-handle={i} style:cursor={CURSORS[(i + Math.round((n.look.rotation ?? 0) / 45) + 8) % 4]}
                  x={(hx * n.look.width) / 2 - 4 / z} y={(hy * n.look.height) / 2 - 4 / z} width={8 / z} height={8 / z} rx={2.5 / z} stroke-width={1.5 / z} />{/if}
              {/each}{/if}
            {/if}
          {/if}
        </g>
      {/each}

      {#if dotted}{@const b = boxOf(dotted)}{@const z = editor.zoom}
        <g class="pull" data-link={dotted.id}><title>Drag onto a screen: pressing this will open it</title><circle class="reach" cx={b.x + b.width + 24 / z} cy={b.y + b.height / 2} r={14 / z} /><circle cx={b.x + b.width + 24 / z} cy={b.y + b.height / 2} r={6.5 / z} stroke-width={2 / z} /></g>
      {/if}
      {#if reaching && editor.one}{@const b = boxOf(editor.one)}{@const target = reaching.to ? spot(editor.part(reaching.to)) : null}{@const c = curve(b, target ?? { x: reaching.x, y: reaching.y, width: 0, height: 0 })}
        {#if target}<rect class="target" {...target} stroke-width={3 / editor.zoom} />{/if}
        <g class="wire"><path d="{c.d}{c.tip}" stroke-width={2.5 / editor.zoom} /></g>
      {/if}
      {#if pen.length}
        <g class="marks" pointer-events="none">
          <path d={penPath} stroke-width={2 / editor.zoom} />
          {#each pen as p, i}
            {#if i === pen.length - 1 && p.out && p.in}<line x1={p.x + p.in[0]} y1={p.y + p.in[1]} x2={p.x + p.out[0]} y2={p.y + p.out[1]} stroke-width={1 / editor.zoom} />{/if}
            <circle class="handle" cx={p.x} cy={p.y} r={4 / editor.zoom} stroke-width={1.5 / editor.zoom} />
          {/each}
        </g>
      {/if}
      {#if board.type === "print"}
        {@const bleed = bleedMm(shown) / unitMm(shown)}{@const safe = 3 / unitMm(shown)}
        <rect class="bleed" x={-bleed} y={-bleed} width={board.width + bleed * 2} height={board.height + bleed * 2} stroke-width={1 / editor.zoom} />
        <rect class="safe" x={safe} y={safe} width={Math.max(0, board.width - safe * 2)} height={Math.max(0, board.height - safe * 2)} stroke-width={1 / editor.zoom} stroke-dasharray="{4 / editor.zoom}" />
      {/if}
      {#if lined}
        {#if board.grid}{#each cells(board.grid, { x: 0, y: 0, width: board.width, height: board.height }) as c}<rect class="cell" {...c} />{/each}{/if}
        {#each nodes as n (n.id)}{#if n.grid && !isHidden(editor.doc, n)}<g transform={place(n)}>{#each cells(n.grid, { x: -n.look.width / 2, y: -n.look.height / 2, width: n.look.width, height: n.look.height }) as c}<rect class="cell" {...c} />{/each}</g>{/if}{/each}
        {#each ["x", "y"] as const as axis}{#each board.guides?.[axis] ?? [] as at, i}{@const z = editor.zoom}{@const far = 100000}
          <g class="own" class:down={axis === "y"} data-guide="{axis} {i}"><title>Guide at {at}. Drag it back to the ruler to remove it</title>
            {#each [9, 1] as w}<line x1={axis === "x" ? at : -far} x2={axis === "x" ? at : far} y1={axis === "y" ? at : -far} y2={axis === "y" ? at : far} stroke-width={w / z} class:reach={w > 1} />{/each}</g>
        {/each}{/each}
      {/if}
      {#if guides.x !== null}<line class="guide" x1={guides.x} x2={guides.x} y1="0" y2={board.height} stroke-width={1 / editor.zoom} />{/if}
      {#if guides.y !== null}<line class="guide" y1={guides.y} y2={guides.y} x1="0" x2={board.width} stroke-width={1 / editor.zoom} />{/if}
      {#each spaces as g}{@const z = editor.zoom}<line class="gap" x1={g.x1} y1={g.y1} x2={g.x2} y2={g.y2} stroke-width={1 / z} />
        <g class="much" transform="translate({(g.x1 + g.x2) / 2} {(g.y1 + g.y2) / 2}) scale({1 / z})"><rect x={-(String(g.by).length * 3.5 + 6)} y="-9" width={String(g.by).length * 7 + 12} height="18" rx="9" /><text y="4">{g.by}</text></g>{/each}
      {#if band}<rect class="band" {...band} stroke-width={1 / editor.zoom} />{/if}
      {#if stroke}<line class="line" x1={stroke[0]} y1={stroke[1]} x2={stroke[2]} y2={stroke[3]} stroke-width="4" stroke-linecap="round" />{/if}
    </g>
    {#each frames as n (n.id)}
      {@const [x, y] = onScreen(n.look.x - n.look.width / 2, n.look.y - n.look.height / 2)}
      <text class="label" class:on={editor.selection.includes(n.id)} data-id={n.id} {x} y={y - 7}>{n.name}</text>
    {/each}
    {#if ruled}{@const z = editor.zoom}
      <g class="ruler" data-guide="y -1"><title>Pull down for a guide</title><rect width={wide} height={RULER} />
        {#if around}<rect class="span" x={onScreen(around.x, 0)[0]} width={around.width * z} height={RULER} />{/if}
        {#each marks(-editor.pan.x / z, (wide - editor.pan.x) / z, z) as m (m.at)}{@const x = m.at * z + editor.pan.x}<line x1={x} x2={x} y1={m.long ? 0 : RULER - 4} y2={RULER} />{#if m.long}<text x={x + 3} y="8.5">{m.at}</text>{/if}{/each}</g>
      <g class="ruler side" data-guide="x -1"><title>Pull sideways for a guide</title><rect y={RULER} width={RULER} height={Math.max(0, high - RULER)} />
        {#if around}<rect class="span" y={onScreen(0, around.y)[1]} width={RULER} height={around.height * z} />{/if}
        {#each marks((RULER - editor.pan.y) / z, (high - editor.pan.y) / z, z) as m (m.at)}{@const y = m.at * z + editor.pan.y}<line y1={y} y2={y} x1={m.long ? 0 : RULER - 4} x2={RULER} />{#if m.long}<text transform="translate(8.5 {y - 3}) rotate(-90)">{m.at}</text>{/if}{/each}</g>
    {/if}
  </svg>
  {#if editor.many && !panels.phone}
    {#each editor.screens as p (p.board.id)}{@const id = p.board.id}{@const r = spot(p)}{@const [x, y] = onScreen(r.x, r.y)}
      <div class="name" class:on={id === board.id} data-screen={id} style:left="{x}px" style:top="{y - 30}px" style:max-width="{Math.max(40, r.width * editor.zoom)}px" onpointerdown={(e) => startScreen(id, e)}>
        {#if editor.naming === id && editor.drawer !== "layers"}<input use:pickAll aria-label="Screen name" value={editor.nameOf(id)} onpointerdown={(e) => e.stopPropagation()} {...nameField((v) => editor.renameScreen(id, v))} />
        {:else}{#if editor.home === id}<Icon name="home" />{/if}<span>{editor.nameOf(id)}</span>{/if}
      </div>
    {/each}
    {#each wires as w (w.key)}{#if w.far && w.mine}{@const [x, y] = onScreen(w.box.x + w.box.width, w.box.y + w.box.height / 2)}<span class="far" style:left="{x + 12}px" style:top="{y}px"><Icon name="right" />{w.far}</span>{/if}{/each}
  {/if}
  {#if last && editor.tool === "select" && !editor.animating && !editor.guest}{@const [x, y] = onScreen(last.x + last.width, last.y)}
    <button class="after" aria-label="Add a screen" title="Add a screen" style:left="{x + 18}px" style:top="{y}px" onpointerdown={(e) => e.stopPropagation()} ondblclick={(e) => e.stopPropagation()} onclick={() => editor.addScreen(undefined, "", editor.page?.screens.at(-1))}><Icon name="plus" /></button>
  {/if}
  {#if guiding && !guiding.gone}{@const [x, y] = onScreen(guiding.axis === "x" ? guiding.at : 0, guiding.axis === "y" ? guiding.at : 0)}
    <div class="size told" style:left="{guiding.axis === "x" ? x + 26 : 60}px" style:top="{guiding.axis === "y" ? y + 8 : 60}px" aria-hidden="true">{guiding.at}</div>{/if}
  {#if around && sizing}
    {@const [x, y] = onScreen(around.x + around.width / 2, around.y + around.height)}
    <div class="size" class:made={!!editor.one && (!!editor.one.component || !!instanceOf(editor.doc, editor.one))} style:left="{x}px" style:top="{y + 12}px" aria-hidden="true">{Math.round(editor.one?.look.width ?? around.width)} × {Math.round(editor.one?.look.height ?? around.height)}</div>
  {/if}
</div>

<style>
  .bleed, .safe { fill: none; pointer-events: none; stroke: #bc2229; opacity: 0.6; }
  .safe { stroke: #2d6cdf; }
  .stage { position: absolute; inset: 0; background: radial-gradient(circle, var(--dots) 1px, transparent 1.4px) 0 0 / 1.375rem 1.375rem; touch-action: none; overflow: hidden; }
  .dropping { outline: 0.1875rem solid var(--mark); outline-offset: -0.1875rem; }
  svg { display: block; user-select: none; -webkit-user-select: none; }
  .drawing { cursor: crosshair; }
  .drawing [data-id], .drawing .handle { pointer-events: none; }
  .hand { cursor: grab; }
  .panning { cursor: grabbing; }
  .paper { filter: drop-shadow(0 1.125rem 1.875rem rgb(0 8 18 / 0.28)); }
  .other { pointer-events: none; } .sheet { fill: #fff; filter: drop-shadow(0 1.125rem 1.875rem rgb(0 8 18 / 0.2)); }
  .current { fill: none; stroke: var(--mark); pointer-events: none; } .current.soft { opacity: 0.35; }
  .fold { stroke: #ff7050; pointer-events: none; }
  .wire { pointer-events: none; } .wire path { fill: none; stroke: #ff7050; stroke-linecap: round; stroke-linejoin: round; } .wire circle { fill: #ff7050; } .wire.quiet { opacity: 0.4; }
  .pull { cursor: crosshair; } .pull circle { fill: #ff7050; stroke: #fff; } .pull .reach { fill: transparent; stroke: none; } .pull:hover circle:not(.reach) { fill: #e4532f; }
  .target { fill: rgb(255 112 80 / 0.14); stroke: #ff7050; pointer-events: none; }
  .name { position: absolute; display: flex; align-items: center; gap: 0.3125rem; height: 1.625rem; padding: 0 0.25rem; font-size: 0.8125rem; font-weight: 600; color: var(--muted); cursor: grab; user-select: none; -webkit-user-select: none; }
  .name span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .name:hover { color: var(--bright); } .name.on { color: var(--mark); } .name :global(svg) { width: 0.9375rem; height: 0.9375rem; flex: none; }
  .name input { width: 9.375rem; border: 0; border-radius: 0.4375rem; padding: 0.1875rem 0.5rem; background: var(--field); color: var(--bright); box-shadow: inset 0 0 0 1.5px var(--mark); font: inherit; }
  .far { position: absolute; transform: translateY(-50%); display: flex; align-items: center; gap: 0.3125rem; white-space: nowrap; background: #e4532f; color: #fff; font-size: 0.75rem; font-weight: 600; padding: 0.25rem 0.625rem 0.25rem 0.4375rem; border-radius: 62.4375rem; pointer-events: none; } .far :global(svg) { width: 0.875rem; height: 0.875rem; }
  .after { position: absolute; width: 2.375rem; height: 2.375rem; border: 0; border-radius: 50%; display: grid; place-items: center; background: var(--panel); color: var(--steel); } .after:hover { background: var(--soft); color: var(--accent); } .after :global(svg) { width: 1.25rem; height: 1.25rem; }
  .marks { fill: none; stroke: var(--mark); }
  .marks.component { stroke: #7b3fc4; }
  .box { pointer-events: none; }
  .through, .behind { pointer-events: none; }
  .hovered { fill: none; stroke: var(--mark); pointer-events: none; }
  .asking { cursor: crosshair; } .asking.panning { cursor: grabbing; } .asking .locked { pointer-events: auto; }
  .label { font-size: 0.75rem; font-weight: 600; fill: var(--muted); }
  .label.on { fill: var(--mark); }
  .size { position: absolute; transform: translateX(-50%); background: var(--mark); color: #fff; font-size: 0.8125rem; font-weight: 600; line-height: 1; padding: 0.375rem 0.625rem; border-radius: 0.5625rem; white-space: nowrap; pointer-events: none; font-variant-numeric: tabular-nums; }
  .size.made { background: #7b3fc4; }
  .inside { fill: none; stroke: var(--steel); pointer-events: none; }
  .handle { fill: #fff; }
  .handle.on { fill: var(--mark); }
  .pin { fill: var(--mark); stroke: none; pointer-events: none; }
  .gap { stroke: #e4532f; pointer-events: none; } .much { pointer-events: none; } .much rect { fill: #c23a18; } .much text { fill: #fff; font: 600 11px/1 Inter, system-ui, sans-serif; text-anchor: middle; font-variant-numeric: tabular-nums; }
  .cell { fill: rgb(255 112 80 / 0.12); pointer-events: none; }
  .own { cursor: ew-resize; } .own.down { cursor: ns-resize; } .own line { stroke: #1f9bb5; pointer-events: none; } .own .reach { stroke: transparent; pointer-events: stroke; }
  .drawing .own, .hand .own { pointer-events: none; } .drawing .own .reach, .hand .own .reach { pointer-events: none; }
  .ruler { cursor: ns-resize; } .ruler.side { cursor: ew-resize; } .ruler rect { fill: var(--field); } .ruler .span { fill: var(--mark); opacity: 0.22; }
  .ruler line { stroke: var(--steel); opacity: 0.6; } .ruler text { fill: var(--muted); font: 500 8.5px/1 Inter, system-ui, sans-serif; font-variant-numeric: tabular-nums; } .ruler line, .ruler text { pointer-events: none; }
  .told { background: #1f7f95; }
  .guide { stroke: #e0389a; pointer-events: none; }
  .line { stroke: var(--mark); pointer-events: none; }
  .band { fill: rgb(47 123 246 / 0.12); stroke: var(--mark); pointer-events: none; }
</style>
