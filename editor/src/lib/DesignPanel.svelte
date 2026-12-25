<script lang="ts">
  import FollowField from "./FollowField.svelte";
  import { styler } from "./styler.svelte";
  import { OURS } from "./fonts";
  import MeshEditor from "./MeshEditor.svelte";
  import { pageMm } from "../../../bindings/render/print.js";
  import ColorField from "./ColorField.svelte";
  import ElementSection from "./ElementSection.svelte";
  import EffectsSection from "./EffectsSection.svelte";
  import ExportSection from "./ExportSection.svelte";
  import { contrast } from "./looks";
  import { editor } from "./editor.svelte";
  import LayerHead from "./LayerHead.svelte";
  import { rectOf } from "./project";
  import ScreenSection from "./ScreenSection.svelte";
  import Section from "./Section.svelte";
  import LookLists from "./LookLists.svelte";
  import GridFields from "./GridFields.svelte";
  import { dress, type Dress, dressOf, tidy } from "./rich";
  import UsedColours from "./UsedColours.svelte";
  import Icon, { type IconName } from "./Icon.svelte";
  import { instanceOf, mainOf, resizeTo, rotateTo, snapshot, variantsOf } from "./compose";
  import { type Align, find, type Gradient, holderOf, holds, type Layout, type Look, moveNodes, type Pin, type PinTo, possibleParents, readableOn, withParts } from "./model";
  import { readFont } from "./media";
  import { pickFiles } from "./files";
  import { type Size, SIZES } from "./templates";
  import { STYLES } from "./teqons";
  import NumberField from "./NumberField.svelte";
  import { keyText } from "./tools";

  const ALIGN: [Align, string][] = [
    ["left", "Align left"], ["center", "Align centre"], ["right", "Align right"],
    ["top", "Align top"], ["middle", "Align middle"], ["bottom", "Align bottom"],
  ];
  let reach = $state(0.2), steps = $state(6);
  const BOARDS: [string, number, number, string, number?][] = [
    ["Animation", 800, 560, "animated"], ["Phone", 390, 844, "app"], ["Desktop", 1440, 900, "app"],
    ["Button", 320, 160, "component"], ["Square post", 1080, 1080, "animated"],
    ["A4 paper", 1240, 1754, "print", 210], ["A5 flyer", 1240, 1754, "print", 148], ["A3 poster", 1754, 2480, "print", 297],
    ["Business card", 1063, 591, "print", 90], ["Roll-up banner", 1000, 2350, "print", 850],
  ];
  const HINGES = [["The nearest side", ""], ["Its top", "0,-1"], ["Its bottom", "0,1"], ["Its left", "-1,0"], ["Its right", "1,0"]];
  const n = $derived(editor.one);
  const holder = $derived(n ? holderOf(editor.doc, n) : undefined);
  const inst = $derived(n ? instanceOf(editor.doc, n) : undefined);
  const part = $derived(!!inst && inst !== n); // sits inside a copy of a component
  const parents = $derived(n ? possibleParents(editor.doc, n.id) : []);

  const set = (patch: Partial<Look>) => editor.set(patch);
  const size = (patch: { width?: number; height?: number }) => {
    if (n!.instance) return set(patch);
    if (n!.element) return own((x) => { x.look.width = patch.width!; if ("hug" in x.element!.props) x.element!.props.hug = false; }, "size");
    editor.change((d) => {
      const node = find(d, n!.id)!;
      if (node.layout) node.layout.hug = false;
      if (node.type === "text" && patch.width) node.look.wrap = true;
      resizeTo(d, snapshot(d, node.id), patch);
    }, "size");
  };
  const own = (f: (x: NonNullable<typeof n>) => void, tag = "") => editor.change((d) => f(find(d, n!.id)!), tag);
  const layout = (patch: Partial<Layout>) => own((x) => { Object.assign(x.layout!, patch); if (x.tokens) { if ("gap" in patch) delete x.tokens.gap; if (patch.padding) for (const k of ["sides", "ends"]) delete x.tokens[k]; } }, "layout " + Object.keys(patch));
  const pin = (patch: Pin) => own((x) => { x.pin = JSON.parse(JSON.stringify({ ...x.pin, ...patch })); });
  const gradient = (patch: Partial<Gradient>) => set({ gradient: { ...JSON.parse(JSON.stringify(n!.look.gradient)), ...patch } });
  const stop = (i: number, patch: Partial<Gradient["stops"][0]>) => gradient({ stops: n!.look.gradient!.stops.map((s, j) => ({ ...s, ...(i === j ? patch : {}) })) });
  const PINS: [PinTo, string, string][] = [["start", "Left", "Top"], ["center", "Centre", "Middle"], ["end", "Right", "Bottom"], ["both", "Left and right", "Top and bottom"], ["scale", "Scales", "Scales"]];
  const drawn = $derived(!!n && ["rect", "ellipse", "path", "frame"].includes(n.type));

  const dashOf = (k: Look) => (!k.dash ? "" : k.dash[0] === 0 ? "dots" : "dashes");
  /** How well one layer's text reads on what it sits on: its own fill, else its frame, else the board. */
  const readable = $derived.by(() => {
    const k = n?.look;
    if (!n || !k?.text || k.gradient || k.textStroke) return null;
    let back = n.type === "text" ? undefined : k.fill;
    for (let p = holder; !back && p; p = holderOf(editor.doc, p)) { if (p.look.gradient) return null; back = p.look.fill; }
    back ??= editor.doc.board.background ?? "#FFFFFF";
    // Something else lies behind loose text: no telling what it is read against.
    if (n.type === "text" && editor.doc.nodes!.some((o) => o !== n && !holds(o) && o.id !== n.id && o.type !== "text" && Math.abs(o.look.x - k.x) < (o.look.width + k.width) / 2 && Math.abs(o.look.y - k.y) < (o.look.height + k.height) / 2)) return null;
    const ratio = contrast(worn.textColor || "#1D1B29", back), need = (k.fontSize ?? 16) >= 24 || ((k.fontSize ?? 16) >= 18.6 && (k.fontWeight ?? 400) >= 700) ? 3 : 4.5;
    return { ratio, need, ok: ratio >= need };
  });

  async function addFont() {
    try {
      const [file] = await pickFiles(".ttf,.otf");
      if (!file) return;
      const font = await readFont(file);
      await editor.addFont(font);
      set({ font: font.family, ...(n!.look.fontWeight ? {} : { fontWeight: font.weight }) });
    } catch (e) { editor.say(e instanceof Error ? e.message : String(e)); }
  }
  const moveTo = (x: number, y: number) => editor.change((d) => moveNodes(d, [n!.id], x - n!.look.x, y - n!.look.y));
  const board = (patch: object) => {
    const was = rectOf(editor.doc);
    editor.change((d) => Object.assign(d.board, patch), "board " + Object.keys(patch).join());
    editor.makeRoom(was);
  };

  // Some of the words picked in the box: letters, size and colour then change only them.
  let chosen = $state<{ id: string; from: number; to: number } | null>(null);
  const some = $derived(chosen && n && chosen.id === n.id && chosen.to <= (n.look.text?.length ?? 0) && !n.part && !n.look.curve && !n.look.textPath ? chosen : null);
  const worn = $derived<Look>(some ? { ...n!.look, ...dressOf(n!.look, some.from, some.to) } : n?.look ?? editor.selected[0]?.look);
  function choose(e: Event & { currentTarget: HTMLTextAreaElement }) { const { selectionStart: from, selectionEnd: to } = e.currentTarget; chosen = to > from ? { id: n!.id, from, to } : null; }
  /** Dress the picked words, or all of them. */
  function wear(p: Dress) {
    if (some) return set({ runs: dress(n!.look, some.from, some.to, Object.fromEntries(Object.entries(p).map(([k, v]) => [k, v ?? ""]))) });
    const own = n?.look.runs?.map((r) => Object.fromEntries(Object.entries(r).filter(([k]) => !(k in p)))) as Look["runs"];
    set({ ...Object.fromEntries(Object.entries(p).map(([k, v]) => [k, v || undefined])), ...(own && { runs: tidy(own, n!.look.text!.length) }) });
  }
  const heavy = $derived((worn?.fontWeight ?? 400) >= 600);
  const DRESSED: [string, string, () => boolean, () => void][] = [
    ["b", "Bold", () => heavy, () => wear({ fontWeight: heavy ? 400 : 700 })], ["u", "Underline", () => !!worn.underline, () => wear({ underline: !worn.underline })], ["s", "Strike through", () => !!worn.strike, () => wear({ strike: !worn.strike })],
  ];
  function dressKeys(e: KeyboardEvent) {
    if (!(e.metaKey || e.ctrlKey) || e.altKey || e.shiftKey || !n?.look.text) return;
    const d = DRESSED.find(([k]) => k !== "s" && k === e.key.toLowerCase());
    if (d) { e.preventDefault(); d[3](); }
  }
  const limits = (p: NonNullable<NonNullable<typeof n>["limits"]>) => own((x) => { const next = Object.fromEntries(Object.entries({ ...x.limits, ...p }).filter(([, v]) => v)); if (Object.keys(next).length) x.limits = next; else delete x.limits; }, "limits " + Object.keys(p));
  let limiting = $state(false);

  /** The first letter typed on a shape also picks a colour that can be read on it. */
  function label(text: string) {
    if (n!.type === "text") return set({ text });
    const fresh = n!.look.textColor ? {} : { textColor: readableOn(n!.look.fill), fontWeight: 600 };
    set({ ...fresh, text: text || undefined });
  }

  function attach(parent: string) {
    editor.change((d) => {
      const node = find(d, n!.id)!;
      if (!parent) delete node.rig;
      else node.rig = { ...node.rig, parent };
    });
  }

  const masked = $derived(withParts(editor.doc, editor.selection).some((p) => p.mask || editor.doc.nodes!.some((x) => x.mask === p.id)));
  /** The flow of a frame: none, a row or a column. */
  function flow(to: "" | "row" | "column") {
    if (!to) return own((x) => { delete x.layout; });
    if (n!.layout) layout({ direction: to }); else { editor.addLayout(); layout({ direction: to }); }
  }
  const FLOWS: ["" | "row" | "column", string, IconName][] = [["", "Free: place things by hand", "free"], ["row", "In a row", "row"], ["column", "In a column", "column"]];
</script>

{#snippet act(label: string, icon: IconName, run: () => unknown, title = label)}
  <button class="tiny" aria-label={label} {title} onclick={run}><Icon name={icon} /></button>
{/snippet}

{#snippet ink(look: Look)}
  <ColorField label="Words" prop={some ? undefined : "textColor"} value={(n ? worn : look).textColor || "#1D1B29"} set={(textColor) => (n ? wear({ textColor }) : set({ textColor }))} />
  {#if readable}<p class="hint read" class:poor={!readable.ok}><i></i>{readable.ok ? "Easy to read here" : "Hard to read here"}: {readable.ratio.toFixed(1).replace(".0", "")} to 1{readable.ok ? "" : `, aim for ${readable.need}`}</p>{/if}
  <ColorField label="Letter edge" optional value={look.textStroke} set={(textStroke) => set({ textStroke, textStrokeWidth: textStroke ? look.textStrokeWidth ?? 2 : undefined })} />
  {#if look.textStroke}<div class="row gap"><NumberField label="Edge width" min={0} max={100} value={look.textStrokeWidth ?? 1} set={(textStrokeWidth) => set({ textStrokeWidth })} /></div>{/if}
{/snippet}

{#if editor.selected.length}
  {@const look = editor.selected[0].look}
  <LayerHead>
    <div class="acts">
      {#if editor.simple}
        {@render act("Forward", "up", () => editor.order("up"), "Bring forward (])")}{@render act("Back", "down", () => editor.order("down"), "Send backward ([)")}{@render act("Copy", "copy", editor.duplicate, "Make another")}{@render act("Delete", "trash", editor.remove)}
      {:else if !part}
        {#if n && !n.layout && !n.instance && !n.element || !n}{@render act("Auto-layout", "layout", () => editor.addLayout(), "Auto-layout (⇧A)")}{/if}
        {@render act("Group", "group", () => editor.group("group"), "Group (⌘G)")}
        {#if n && holds(n) && !n.instance && !n.component}{@render act("Ungroup", "ungroup", () => editor.ungroup(), "Ungroup (⇧⌘G)")}{/if}
        {@render act(n ? "Frame it" : "Frame them", "frame", () => editor.group("frame"), "Put in a frame")}
        {#if n && !n.component && !n.instance}{@render act("Make component", "component", () => editor.makeComponent())}{/if}
        {#if n && ["path", "rect", "ellipse"].includes(n.type)}{@render act("Edit points", "points", () => editor.editPoints(n.id))}{/if}
        {#if n?.type === "path"}{@render act("Simplify", "simplify", () => editor.simplify(), "Simplify: fewer points")}{/if}
        {#if !n}{@render act("Mask with front", "mask", () => editor.mask(), "Mask: show them only inside the one in front")}{/if}
        {#if masked}{@render act("Remove mask", "unmask", () => editor.unmask())}{/if}
        {#if !n}{@render act("Unite", "unite", () => editor.combine("unite"))}{@render act("Subtract", "subtract", () => editor.combine("subtract"), "Subtract: cut the others out of the one at the back")}{@render act("Intersect", "intersect", () => editor.combine("intersect"), "Intersect: keep where they overlap")}{@render act("Exclude", "exclude", () => editor.combine("exclude"), "Exclude: keep where they don't overlap")}{/if}
      {/if}
    </div>
    {#if editor.selected.length === 2 && !editor.simple}
      <div class="row wrap pair">
        {#if editor.selected.filter((s) => s.type === "text").length === 1}<button class="btn" onclick={() => editor.textOnPath()}>Text along shape</button>{/if}
        <button class="btn" title="Add the shapes in between" onclick={() => editor.blend(steps)}>Blend, {steps} steps</button><input type="range" min="1" max="30" aria-label="Steps in the blend" bind:value={steps} />
      </div>
    {/if}
  </LayerHead>

  <Section title="Place" id="place">
    <div class="row aligns">
      <div class="seg">{#each ALIGN.slice(0, 3) as [how, label]}<button title={label} aria-label={label} onclick={() => editor.align(how)}><Icon name={how} /></button>{/each}</div>
      <div class="seg">{#each ALIGN.slice(3) as [how, label]}<button title={label} aria-label={label} onclick={() => editor.align(how)}><Icon name={how} /></button>{/each}</div>
      {#if editor.selected.length > 2}<div class="seg"><button title="Even gaps, side to side" aria-label="Even gaps, side to side" onclick={() => editor.distribute("x")}><Icon name="spreadX" /></button><button title="Even gaps, up and down" aria-label="Even gaps, up and down" onclick={() => editor.distribute("y")}><Icon name="spreadY" /></button></div>{/if}
    </div>
    {#if n && !editor.simple}
      <div class="grid2 gap">
        <NumberField label="X" name="Centre X" value={n.look.x} set={(v) => moveTo(v, n.look.y)} />
        <NumberField label="Y" name="Centre Y" value={n.look.y} set={(v) => moveTo(n.look.x, v)} />
        <NumberField label="W" name="Width" min={1} value={n.look.width} set={(width) => size({ width })} />
        {#if !n.element}<NumberField label="H" name="Height" min={1} value={n.look.height} set={(height) => size({ height })} />{/if}
        <NumberField label="Turn" name="Rotation in degrees" usual={0} value={n.look.rotation ?? 0} set={(v) => editor.rotate(n.id, v)} />
        {#if n.type === "rect" || (n.type === "frame" && !n.element) || n.type === "image"}
          {#if n.look.corners}{#each [[0, "↖", "Top left corner"], [1, "↗", "Top right corner"], [3, "↙", "Bottom left corner"], [2, "↘", "Bottom right corner"]] as const as [i, sign, name]}<NumberField label={sign} {name} usual={0} min={0} value={n.look.corners[i]} set={(v) => set({ corners: n.look.corners!.map((c, j) => (i === j ? v : c)) as Look["corners"] })} />{/each}
          {:else}<NumberField label="Corner" name="Corner radius" prop="cornerRadius" usual={0} min={0} value={n.look.cornerRadius ?? 0} set={(cornerRadius) => set({ cornerRadius })} />{/if}
          <label class="row check pair2"><input type="checkbox" checked={!!n.look.corners} onchange={(e) => { const r = n.look.cornerRadius ?? 0; set(e.currentTarget.checked ? { corners: [r, r, r, r] } : { corners: undefined, cornerRadius: n.look.corners![0] || undefined }); }} /> Each corner on its own</label>
        {/if}
      </div>
    {/if}
    {#if n && holder?.type === "frame" && !part && !editor.simple}
      <p class="label">Inside {holder.name}</p>
      {#if holder.layout}
        {@const row = holder.layout.direction === "row"}
        <label class="row"><input type="checkbox" checked={n.pin?.free ?? false} onchange={(e) => pin({ free: e.currentTarget.checked || undefined })} /> Placed by hand, not in line</label>
        {#if !n.pin?.free}
        <label class="row"><input type="checkbox" disabled={holder.layout.hug} checked={n.pin?.grow ?? false} onchange={(e) => pin({ grow: e.currentTarget.checked || undefined })} /> Fills the space left {row ? "across" : "down"}</label>
        <label class="row"><input type="checkbox" checked={n.pin?.stretch ?? false} onchange={(e) => pin({ stretch: e.currentTarget.checked || undefined })} /> As {row ? "tall" : "wide"} as the frame</label>
        {@render range()}
        {/if}
      {:else}
        <div class="pins">
          <div class="grid1">
            {#each ["x", "y"] as const as axis, i}
              <label class="field"><select aria-label={i ? "Stays at, up and down" : "Stays at, side to side"} value={n.pin?.[axis] ?? "start"} onchange={(e) => pin({ [axis]: e.currentTarget.value as PinTo })}>{#each PINS as p}<option value={p[0]}>{p[1 + i]}</option>{/each}</select></label>
            {/each}
          </div>
          <div class="pinbox" role="group" aria-label="Which sides it keeps to">
            {#each [["y", "start", "Top"], ["x", "start", "Left"], ["x", "end", "Right"], ["y", "end", "Bottom"]] as const as [axis, side, name]}
              {@const now = n.pin?.[axis] ?? "start"}{@const on = now === side || now === "both"}
              <button class={name.toLowerCase()} aria-pressed={on} aria-label="Keep to the {name.toLowerCase()}" title="Keep to the {name.toLowerCase()}" onclick={() => pin({ [axis]: now === side ? "center" : now === "both" ? (side === "start" ? "end" : "start") : now === "start" || now === "end" ? "both" : side })}><s></s></button>
            {/each}<u></u>
          </div>
        </div>
        <p class="hint">What it keeps to when the frame changes size.</p>
      {/if}
    {/if}
  </Section>

  {#if n?.element && !inst}<ElementSection {n} />{/if}
  {#if n?.type === "frame" && !n.element && !inst && !editor.simple}
    <Section title="Layout">
      <div class="seg" role="group" aria-label="How its contents flow">{#each FLOWS as [to, title, icon]}<button aria-pressed={(n.layout?.direction ?? "") === to} aria-label={title} {title} onclick={() => flow(to)}><Icon name={icon} /></button>{/each}</div>
      {#if n.layout}
        {@const l = n.layout}
        <div class="grid2 gap">
          <NumberField label="Gap" prop="gap" value={l.gap} set={(gap) => layout({ gap })} />
          <label class="field"><span>Line up</span><select aria-label="Line up" value={l.align} onchange={(e) => layout({ align: e.currentTarget.value as "start" })}><option value="start">Start</option><option value="center">Centre</option><option value="end">End</option></select></label>
          {#if l.right === undefined && l.bottom === undefined}
            <NumberField label="Sides" prop="sides" name="Padding left and right" min={0} value={l.padding[0]} set={(v) => layout({ padding: [v, l.padding[1]] })} />
            <NumberField label="Top" prop="ends" name="Padding top and bottom" min={0} value={l.padding[1]} set={(v) => layout({ padding: [l.padding[0], v] })} />
          {:else}
            <NumberField label="Left" name="Padding on the left" min={0} value={l.padding[0]} set={(v) => layout({ padding: [v, l.padding[1]] })} />
            <NumberField label="Right" name="Padding on the right" min={0} value={l.right ?? l.padding[0]} set={(right) => layout({ right })} />
            <NumberField label="Top" name="Padding at the top" min={0} value={l.padding[1]} set={(v) => layout({ padding: [l.padding[0], v] })} />
            <NumberField label="Bottom" name="Padding at the bottom" min={0} value={l.bottom ?? l.padding[1]} set={(bottom) => layout({ bottom })} />
          {/if}
          {#if !l.hug}<label class="field"><span>Pack</span><select aria-label="Pack" value={l.justify} onchange={(e) => layout({ justify: e.currentTarget.value as "start" })}><option value="start">Start</option><option value="center">Centre</option><option value="end">End</option><option value="between">Spread out</option></select></label>{/if}
        </div>
        <label class="row gap"><input type="checkbox" checked={l.right !== undefined || l.bottom !== undefined} onchange={(e) => { const on = e.currentTarget.checked; own((x) => { if (on) Object.assign(x.layout!, { right: l.padding[0], bottom: l.padding[1] }); else { delete x.layout!.right; delete x.layout!.bottom; } }); }} /> Space on each side on its own</label>
        <label class="row"><input type="checkbox" checked={l.hug ?? false} onchange={(e) => layout({ hug: e.currentTarget.checked })} /> Grows and shrinks with its contents</label>
        {#if !l.hug}<label class="row"><input type="checkbox" checked={l.wrap ?? false} onchange={(e) => layout({ wrap: e.currentTarget.checked })} /> New line when full</label>{:else if !holder?.layout}{@render range()}{/if}
      {/if}
      <label class="row gap"><input type="checkbox" checked={n.clip ?? false} disabled={!!n.scroll} onchange={(e) => { const clip = e.currentTarget.checked; own((x) => { if (clip) x.clip = true; else delete x.clip; }); }} /> Hide what goes outside it</label>
      <label class="field"><span>Scrolls</span><select aria-label="Scrolls" value={n.scroll ?? ""} onchange={(e) => { const to = e.currentTarget.value as "" | "x" | "y"; own((x) => { if (to) { x.scroll = to; x.clip = true; } else delete x.scroll; }); }}><option value="">No</option><option value="y">Up and down</option><option value="x">Sideways</option></select></label>
      {#if n.scroll}<p class="hint">What goes past its {n.scroll === "y" ? "bottom" : "right"} edge scrolls into view. Its layers are in the Layers panel.</p>{/if}
      <GridFields grid={n.grid} set={(grid) => own((x) => { if (grid) x.grid = grid; else delete x.grid; }, "grid")} />
    </Section>
  {/if}
  {#if n && !holder && editor.doc.board.scroll && !inst}
    <Section title="When the screen scrolls">
      <label class="row gap"><input type="checkbox" checked={n.fixed ?? false} onchange={(e) => { const on = e.currentTarget.checked; own((x) => { if (on) x.fixed = true; else delete x.fixed; }); }} /> Stays put, like a header or tabs</label>
    </Section>
  {/if}

  {#if n && !editor.simple}
  {#if n.component}
    <Section title="Main component">
      <div class="grid2">
        <label class="field"><span>Name</span><input aria-label="Component name" value={n.component.set} onchange={(e) => { const was = n.component!.set, to = e.currentTarget.value.trim(); if (to) editor.change((d) => { for (const x of d.nodes!) if (x.component?.set === was) x.component.set = to; }); }} /></label>
        <label class="field"><span>Variant</span><input aria-label="Variant name" value={n.component.variant} onchange={(e) => { const to = e.currentTarget.value.trim(); if (to) own((x) => { x.component!.variant = to; }); }} /></label>
      </div>
      <div class="row gap"><button class="btn" onclick={() => editor.addVariant()}>Add variant</button><button class="btn" onclick={() => editor.place(n)}>Place a copy</button></div>
      <p class="hint">Copies follow every change made here.</p>
    </Section>
  {:else if inst}
    {@const main = mainOf(editor.doc, inst)}
    <Section title="Copy of {main?.component?.set}" id="copy">
      {#if n === inst}
        {#if variantsOf(editor.doc, main).length > 1}
          <label class="field"><span>Variant</span><select aria-label="Variant" value={main?.id} onchange={(e) => { const of = e.currentTarget.value; own((x) => { x.instance!.of = of; }); }}>{#each variantsOf(editor.doc, main) as v (v.id)}<option value={v.id}>{v.component!.variant}</option>{/each}</select></label>
        {/if}
        <div class="row gap wrap">
          <button class="btn" onclick={() => { editor.inside = ""; editor.select([main!.id]); }}>Go to main</button>
          <button class="btn" onclick={() => editor.detach()}>Detach</button>
          {#if Object.keys(n.instance?.overrides ?? {}).length}<button class="btn" onclick={() => own((x) => { delete x.instance!.overrides; })}>Undo its changes</button>{/if}
        </div>
      {/if}
      <p class="hint">Double-click to change its text or colours. Its changes are kept when the main component changes.</p>
    </Section>
  {/if}
  {/if}

  {#if n?.look.icon}
    {@const icon = n.look.icon}
    <Section title="Icon: {icon.name}" id="icon">
      <div class="grid2">
        <label class="field"><select aria-label="Style of this icon" value={icon.style} onchange={(e) => editor.changeIcon(n.id, { style: e.currentTarget.value })}>{#each STYLES as [id, name]}<option value={id}>{name}</option>{/each}</select></label>
        <label class="field"><select aria-label="Weight of this icon" value={icon.weight ?? "regular"} onchange={(e) => editor.changeIcon(n.id, { weight: e.currentTarget.value })}><option value="thin">Thin</option><option value="regular">Regular</option><option value="bold">Bold</option></select></label>
      </div>
      <div class="row gap"><label class="row check"><input type="checkbox" checked={icon.tile ?? false} onchange={(e) => editor.changeIcon(n.id, { tile: e.currentTarget.checked })} /> On a tile</label>
        <label class="row check"><input type="checkbox" checked={icon.corners === "sharp"} onchange={(e) => editor.changeIcon(n.id, { corners: e.currentTarget.checked ? "sharp" : "round" })} /> Sharp</label>
        <button class="btn" onclick={() => (editor.drawer = "insert")}>Swap…</button></div>
    </Section>
  {:else if n?.look.mesh}
    <Section title="Soft colours"><MeshEditor node={n} /></Section>
  {:else if n?.type === "image"}
    {@const focus = n.look.focus ?? [0.5, 0.5]}
    <Section title="Picture">
      <div class="grid2">
        <label class="field"><select aria-label="Image fit" value={n.look.fit ?? "cover"} onchange={(e) => set({ fit: e.currentTarget.value as "cover" })}><option value="cover">Fill and crop</option><option value="contain">Show all</option><option value="fill">Stretch</option></select></label>
        <button class="btn" onclick={async () => { try { const [f] = await pickFiles("image/png,image/jpeg,image/webp,image/gif"); if (f) await editor.replaceImage(n.id, f); } catch (e) { editor.say(String((e as Error).message ?? e)); } }}>Replace…</button>
      </div>
      {#if (n.look.fit ?? "cover") === "cover"}
        {#each [["Across", 0], ["Down", 1]] as const as [label, i]}
          <label class="row"><span class="name">{label}</span><input type="range" min="0" max="1" step="0.01" aria-label="Crop {label.toLowerCase()}" value={focus[i]} oninput={(e) => { const v = +e.currentTarget.value; set({ focus: i ? [focus[0], v] : [v, focus[1]] }); }} /></label>
        {/each}
        <label class="row"><span class="name">Zoom in</span><input type="range" min="1" max="5" step="0.01" aria-label="Crop zoom" value={n.look.imageZoom ?? 1} oninput={(e) => set({ imageZoom: +e.currentTarget.value === 1 ? undefined : +e.currentTarget.value })} /></label>
      {/if}
      <div class="row"><label class="row check"><input type="checkbox" checked={n.look.flipX ?? false} onchange={(e) => set({ flipX: e.currentTarget.checked || undefined })} /> Flip sideways</label>
        <label class="row check"><input type="checkbox" checked={n.look.flipY ?? false} onchange={(e) => set({ flipY: e.currentTarget.checked || undefined })} /> Upside down</label></div>
      <div class="cut"><button class="btn" title="For somebody or something in a photo" onclick={() => (editor.cutting = n.id)}>Cut out the subject…</button><button class="btn" title="For a subject on one even colour" onclick={() => editor.cutOut(n.id, reach)}>Cut out plain background</button>
        <label class="row"><span class="name">How much</span><input type="range" min="0" max="0.8" step="0.05" aria-label="How much background to cut out" bind:value={reach} /></label></div>
    </Section>
  {/if}

  {#if n?.type === "text"}{@render words()}{/if}

  {#if editor.selected.some((s) => s.type !== "text" && s.type !== "group" && !s.element)}
    {#if look.icon}
      <Section title="Colour">
        <ColorField label="Main" prop="fill" value={look.fill} set={(fill) => set({ fill })} />
        <ColorField label="Accent" prop="stroke" value={look.stroke} set={(stroke) => set({ stroke })} />
      </Section>
    {:else}
      {#if n?.type !== "image"}
        <Section title="Fill" empty={!look.fill && !look.gradient}>
          {#snippet actions()}{#if !look.fill && !look.gradient}{@render act("Add fill", "plus", () => set({ fill: "#BC2229" }))}{:else if drawn && !editor.simple && (look.fills?.length ?? 0) < 12}{@render act("Add another fill", "plus", () => set({ fills: [...(look.fills ?? []), { color: "#FFFFFF", opacity: 0.3 }] }), "Add another fill on top")}{/if}{/snippet}
          {#if drawn}
            <div class="seg kinds" role="group" aria-label="Kind of fill">
              <button aria-pressed={!look.gradient} aria-label="Plain colour" title="One colour" onclick={() => { if (look.gradient) set({ gradient: undefined, fill: look.fill ?? look.gradient.stops[0].color.slice(0, 7) }); }}><Icon name="rect" />Plain</button>
              <button aria-pressed={!!look.gradient} aria-label="Use a gradient" title="Colours that run into each other" onclick={() => { if (!look.gradient) set({ gradient: { type: "linear", angle: 90, stops: [{ at: 0, color: look.fill ?? "#BC2229" }, { at: 1, color: "#011B33" }] } }); }}><Icon name="gradient" />Gradient</button>
              {#if n && !editor.simple && !n.mask && !n.rig}<button aria-pressed="false" aria-label="Soft colours" title="Colours that melt together, placed by hand" onclick={() => editor.softColours(n.id)}><Icon name="soft" />Soft</button>{/if}
              {#if n && !editor.simple && !inst}<button aria-pressed="false" aria-label="Fill it with a picture" title="Show a picture in this shape" onclick={async () => { try { const [f] = await pickFiles("image/png,image/jpeg,image/webp,image/gif"); if (f) await editor.pictureFill(n.id, f); } catch (e) { editor.say(String((e as Error).message ?? e)); } }}><Icon name="image" /></button>{/if}
            </div>
          {/if}
          {#if drawn && look.gradient}
            {@const g = look.gradient}
        <div class="grid2">
          <label class="field"><select aria-label="Gradient type" value={g.type} onchange={(e) => gradient({ type: e.currentTarget.value as "linear" })}><option value="linear">Linear</option><option value="radial">Radial</option><option value="angular">Angular</option></select></label>
          {#if g.type !== "radial"}<NumberField label="Angle" name="Gradient angle" value={g.angle ?? 0} set={(angle) => gradient({ angle: angle || undefined })} />{/if}
        </div>
        {#each g.stops as s, i}
          <div class="stop"><ColorField label="Colour {i + 1}" value={s.color} set={(color) => stop(i, { color })} />
            <div class="row"><input type="range" min="0" max="1" step="0.01" aria-label="Place of colour {i + 1}" value={s.at} oninput={(e) => stop(i, { at: +e.currentTarget.value })} />
              {#if g.stops.length > 2}<button class="btn icon" aria-label="Remove colour {i + 1}" onclick={() => gradient({ stops: g.stops.filter((_, j) => j !== i) })}><Icon name="trash" /></button>{/if}</div></div>
        {/each}
        <div class="row"><button class="btn" onclick={() => gradient({ stops: [...g.stops, { at: 1, color: g.stops.at(-1)!.color }] })}>Add colour</button></div>
          {:else}<ColorField label="Fill" bare prop="fill" optional value={look.fill} set={(fill) => set({ fill })} />{/if}
          {#if look.fills}<LookLists {look} of="fills" />{/if}
        </Section>
      {/if}
      <Section title="Outline" empty={!look.stroke}>
        {#snippet actions()}{#if !look.stroke}{@render act("Add outline", "plus", () => set({ stroke: "#011B33", strokeWidth: look.strokeWidth || 2 }))}{:else if !editor.simple && (look.strokes?.length ?? 0) < 12}{@render act("Add another outline", "plus", () => set({ strokes: [...(look.strokes ?? []), { color: "#FFFFFF", width: Math.max(1, Math.round((look.strokeWidth ?? 2) / 3)) }] }), "Add another outline on top")}{/if}{/snippet}
        <ColorField label="Outline" bare prop="stroke" optional value={look.stroke} set={(stroke) => set({ stroke, strokeWidth: stroke ? look.strokeWidth || 2 : undefined })} />
        <div class="grid2 gap"><NumberField label="Width" prop="strokeWidth" name="Outline width" min={0} value={look.strokeWidth ?? 0} set={(strokeWidth) => set({ strokeWidth })} />
          <label class="field"><select aria-label="Line style" value={dashOf(look)} onchange={(e) => { const w = look.strokeWidth || 2, v = e.currentTarget.value; set(v === "dots" ? { dash: [0, w * 2], cap: "round" } : { dash: v === "dashes" ? [w * 3, w * 2] : undefined, ...(look.cap === "round" && look.dash?.[0] === 0 ? { cap: undefined } : {}) }); }}><option value="">Solid line</option><option value="dashes">Dashes</option><option value="dots">Dots</option></select></label>
          {#if n?.type === "path"}<label class="field"><select aria-label="Line ends" value={look.cap ?? "butt"} onchange={(e) => set({ cap: e.currentTarget.value as "round", join: e.currentTarget.value === "round" ? "round" : undefined })}><option value="butt">Flat ends</option><option value="round">Round ends</option><option value="square">Square ends</option></select></label>{/if}
          {#if !editor.simple}<label class="field"><select aria-label="Outline is drawn" value={look.strokeAlign ?? ""} onchange={(e) => set({ strokeAlign: (e.currentTarget.value || undefined) as Look["strokeAlign"] })}><option value="">On the edge</option><option value="inside">Inside</option><option value="outside">Outside</option></select></label>{/if}</div>
        {#if look.strokes}<LookLists {look} of="strokes" />{/if}
      </Section>
    {/if}
  {/if}

  {#if !n && look.text}<Section title="Colour of the words" id="ink">{@render ink(look)}</Section>{/if}
  {#if n && !n.element && !["text", "group", "image", "teqon"].includes(n.type)}{@render words()}{/if}

  <EffectsSection {look} full={n?.type !== "group" && !n?.element && !editor.simple} colours={editor.selected.some((s) => s.type === "image")} />
  {#if !editor.simple && (!n || holds(n))}<UsedColours />{/if}
  {#if !part}<ExportSection />{/if}
{/if}

{#snippet range()}{#if n}
  {#if limiting || n.limits}
    <div class="grid2 gap">
      <NumberField label="Min W" name="Smallest width" min={0} usual={0} value={n.limits?.minW ?? 0} set={(minW) => limits({ minW })} /><NumberField label="Max W" name="Largest width" min={0} usual={0} value={n.limits?.maxW ?? 0} set={(maxW) => limits({ maxW })} />
      <NumberField label="Min H" name="Smallest height" min={0} usual={0} value={n.limits?.minH ?? 0} set={(minH) => limits({ minH })} /><NumberField label="Max H" name="Largest height" min={0} usual={0} value={n.limits?.maxH ?? 0} set={(maxH) => limits({ maxH })} />
    </div>
    <p class="hint">0 is no limit.</p>
  {:else}<button class="btn gap" onclick={() => (limiting = true)}>Smallest and largest size…</button>{/if}
{/if}{/snippet}

{#snippet words()}{#if n}
  <Section title="Words">
    <textarea id="node-text" rows={n.type === "text" || n.look.text ? 2 : 1} aria-label="Words" placeholder={n.type === "text" ? "Type the words" : "Add words to it"} value={n.look.text ?? ""}
      oninput={(e) => { label(e.currentTarget.value); choose(e); }} onselect={choose} onkeyup={choose} onpointerup={choose} onfocus={choose} onkeydown={dressKeys}></textarea>
    {#if n.look.text}
      {#if some}<p class="picked" role="status"><span>Changing <b>{n.look.text.slice(some.from, some.to).trim() || "a space"}</b></span><button class="tiny" aria-label="Change all the words instead" title="Change all the words instead" onclick={() => (chosen = null)}><Icon name="minus" /></button></p>{/if}
      {#if !some && (!editor.simple || n.tokens?.words)}<div class="gap"><FollowField label="Letters" prop="words" value={{ ...(n.look.font && { font: n.look.font }), fontSize: n.look.fontSize ?? 16, lineHeight: n.look.lineHeight ?? 1.25, fontWeight: n.look.fontWeight ?? 400, ...(n.look.letterSpacing && { letterSpacing: n.look.letterSpacing }) }} /></div>{/if}
      <label class="field gap"><select aria-label="Font" value={worn.font ?? ""} onchange={(e) => { const v = e.currentTarget.value; if (v === "+") { e.currentTarget.value = worn.font ?? ""; addFont(); } else wear({ font: v || undefined }); }}>
        <option value="">System font</option>
        {#each [...new Set([...(editor.doc.fonts ?? []).map((f) => f.family), ...Object.keys(OURS), ...(n.look.font ? [n.look.font] : [])])] as f}<option value={f}>{f}</option>{/each}
        <option value="+">Add a font file…</option>
      </select></label>
      <div class="grid2 gap">
        <label class="field">
          <select aria-label="Text weight" value={String(worn.fontWeight ?? 400)} onchange={(e) => wear({ fontWeight: +e.currentTarget.value })}>
            <option value="400">Regular</option><option value="500">Medium</option><option value="600">Semibold</option><option value="700">Bold</option><option value="900">Black</option>
          </select>
        </label>
        <NumberField label="Size" name="Text size" prop={some ? undefined : "fontSize"} usual={16} min={1} value={worn.fontSize ?? 16} set={(fontSize) => wear({ fontSize })} />
        {#if !editor.simple && !some}<NumberField label="Line" name="Line height" usual={1.25} min={0.5} max={5} step={0.05} value={n.look.lineHeight ?? 1.25} set={(v) => set({ lineHeight: v === 1.25 ? undefined : v })} />
        <NumberField label="Spacing" name="Letter spacing" usual={0} step={0.5} value={n.look.letterSpacing ?? 0} set={(v) => set({ letterSpacing: v || undefined })} />{/if}
      </div>
      <div class="row gap">
        <div class="seg" role="group" aria-label="Bold, underline, strike">{#each DRESSED as [tag, name, on, run]}<button aria-pressed={on()} aria-label={name} title={tag === "s" ? name : `${name} (${keyText(`mod ${tag.toUpperCase()}`)})`} onclick={run}><svelte:element this={tag}>{tag.toUpperCase()}</svelte:element></button>{/each}</div>
        {#if n.type === "text" && !n.look.curve && !n.look.textPath}<div class="seg" role="group" aria-label="List">{#each [["bullets", "Bullet list", "•"], ["numbers", "Numbered list", "1."]] as const as [v, name, sign]}<button aria-pressed={n.look.list === v} aria-label={name} title={name} onclick={() => set({ list: n.look.list === v ? undefined : v })}>{sign}</button>{/each}</div>{/if}
        {#if !editor.simple}<label class="field wide"><select aria-label="Capitals" value={n.look.case ?? ""} onchange={(e) => set({ case: (e.currentTarget.value || undefined) as Look["case"] })}><option value="">As typed</option><option value="upper">ALL CAPITALS</option><option value="lower">all small</option><option value="title">Each Word</option></select></label>{/if}
      </div>
      <div class="row gap">
        <div class="seg wide" role="group" aria-label="Text side">{#each [["left", "Left", "textLeft"], ["center", "Centre", "textCenter"], ["right", "Right", "textRight"]] as const as [v, name, icon]}<button aria-pressed={(n.look.align ?? "center") === v} aria-label="Text to the {name.toLowerCase()}" title={name} onclick={() => set({ align: v === "center" ? undefined : v })}><Icon name={icon} /></button>{/each}</div>
        {#if !editor.simple}<label class="row check"><input type="checkbox" checked={n.look.wrap ?? false} onchange={(e) => set({ wrap: e.currentTarget.checked || undefined, ...(!e.currentTarget.checked && { maxLines: undefined }) })} /> New line at edge</label>{/if}
      </div>
      {#if !editor.simple && n.look.wrap}<div class="grid2 gap"><NumberField label="Lines" name="Most lines, then …" min={0} max={99} usual={0} value={n.look.maxLines ?? 0} set={(v) => set({ maxLines: Math.round(v) || undefined })} /><p class="hint side">{n.look.maxLines ? "Longer words end in …" : "0 shows every line"}</p></div>{/if}
      {#if n.type === "text"}
        {#if n.look.textPath}<div class="row gap"><button class="btn" onclick={() => set({ textPath: undefined })}>Take it off the path</button></div>
        {:else if !n.look.wrap}<label class="row gap"><span class="name">Curve</span><input type="range" min="-360" max="360" step="5" aria-label="Curve" value={n.look.curve ?? 0} oninput={(e) => set({ curve: +e.currentTarget.value || undefined })} ondblclick={() => set({ curve: undefined })} /><span class="num">{n.look.curve ?? 0}°</span></label>{/if}
      {/if}
      <div class="gap">{@render ink(n.look)}</div>
    {/if}
  </Section>
{/if}{/snippet}

{#if n && !holder && !part && !editor.simple}
  <Section title="Attached to" folded={!n.rig}>
    <label class="field">
      <select aria-label="Attached to" value={n.rig?.parent ?? ""} onchange={(e) => attach(e.currentTarget.value)}>
        <option value="">Nothing</option>
        {#each parents.filter((p) => !holds(p)) as p (p.id)}<option value={p.id}>{p.name ?? p.id}</option>{/each}
      </select>
    </label>
    {#if n.rig}
      <div class="row">
        <NumberField label="Look shift" name="How far it shifts when looking" value={n.rig.look ?? 0} set={(v) => editor.change((d) => { find(d, n.id)!.rig!.look = v; })} />
        <label class="row check"><input type="checkbox" checked={n.rig.blink ?? false} onchange={(e) => { const blink = e.currentTarget.checked; editor.change((d) => { find(d, n.id)!.rig!.blink = blink; }); }} /> Blinks</label>
      </div>
      <label class="row"><span class="name">Swing</span><input type="range" min="0" max="1" step="0.01" aria-label="Swing" value={n.rig.sway ?? 0} oninput={(e) => { const v = +e.currentTarget.value; editor.change((d) => { const rig = find(d, n.id)!.rig!; if (v) rig.sway = v; else { delete rig.sway; delete rig.hinge; } }, "sway"); }} /><span class="num">{Math.round((n.rig.sway ?? 0) * 100)}</span></label>
      {#if n.rig.sway}
        <label class="field"><span>Joined at</span><select aria-label="Joined at" value={n.rig.hinge?.join() ?? ""} onchange={(e) => { const v = e.currentTarget.value; editor.change((d) => { const rig = find(d, n.id)!.rig!; if (v) rig.hinge = v.split(",").map(Number) as [number, number]; else delete rig.hinge; }); }}>
          {#each HINGES as [label, v]}<option value={v}>{label}</option>{/each}
          {#if n.rig.hinge && !HINGES.some(([, v]) => v === n.rig!.hinge!.join())}<option value={n.rig.hinge.join()}>Its own point</option>{/if}
        </select></label>
      {/if}
    {/if}
    <p class="hint">It moves and squashes with what it's attached to. Good for eyes and labels. With some swing it lags and settles, like an ear or a tail.</p>
  </Section>
{/if}

{#if !editor.selected.length}
  {#if editor.many}<ScreenSection />{/if}
  <Section title={editor.many ? "Size and colour" : "Board"} id="board">
    <div class="grid2">
      <NumberField label="W" name="Board width" min={1} max={8000} value={editor.doc.board.width} set={(width) => board({ width })} />
      <NumberField label="H" name="Board height" min={1} max={8000} value={editor.doc.board.height} set={(height) => board({ height })} />
    </div>
    <div class="row">
      <label class="field wide"><span>Preset</span>
        <select aria-label="Board preset" value="" onchange={(e) => { const b = BOARDS[+e.currentTarget.value]; e.currentTarget.value = ""; board({ width: b[1], height: b[2], type: b[3], print: b[4] ? { width: b[4] } : undefined }); }}>
          <option value="" disabled>Choose a size</option>
          {#each BOARDS as [name, w, h, , mm], i}<option value={i}>{name}, {mm ? `${mm} × ${Math.round((mm * h) / w)} mm` : `${w} × ${h}`}</option>{/each}
        </select>
      </label>
    </div>
    <label class="field gap"><span>Fit the design to</span>
      <select aria-label="Fit the design to" value="" onchange={(e) => { const to = e.currentTarget.value as Size; e.currentTarget.value = ""; editor.refit(to); }}>
        <option value="" disabled>Another size…</option>
        {#each Object.entries(SIZES) as [id, [name, w, h]]}<option value={id}>{name}, {w} × {h}</option>{/each}
      </select></label>
    {#if editor.doc.board.type === "print"}<p class="hint">{pageMm(editor.doc).map((v) => +v.toFixed(1)).join(" × ")} mm when printed. The outer line is the bleed, the inner one the safe area for words. Save it with Share, PDF for a print shop.</p>{/if}
    <div class="gap"><ColorField label="Background" prop="background" value={editor.doc.board.background ?? "#FFFFFF"} set={(background) => board({ background })} /></div>
    {#if !editor.simple}<GridFields grid={editor.doc.board.grid} set={(grid) => editor.change((d) => { if (grid) d.board.grid = grid; else delete d.board.grid; }, "grid")} />{/if}
  </Section>
  <UsedColours />
  <Section title="Style">
    {#if editor.doc.style}<button class="styled" onclick={() => styler.open()}><span>{#each [editor.doc.style.primary, editor.doc.style.secondary, editor.doc.style.background, editor.doc.style.text] as c}<i style:background={c}></i>{/each}</span><b>{editor.doc.style.name}</b><Icon name="right" /></button>{:else}<button class="btn give" onclick={() => styler.open()}><Icon name="style" />Give it a style</button>{/if}
    <p class="hint">Change one colour there and everything that follows it changes.</p>
  </Section>
  <section class="section"><p class="hint">Select something to change it, or right-click it for everything it can do.</p></section>
  <ExportSection />
{/if}

<style>
  .pair2 { grid-column: 1 / -1; }
  .side { margin: 0; align-self: center; }
  .picked { display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; margin: 0.5rem 0 0; padding: 0.25rem 0.375rem 0.25rem 0.75rem; border-radius: 0.8125rem; background: var(--soft); font-size: 0.8125rem; color: var(--muted); }
  .picked span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .picked b { color: var(--bright); }
  .give { display: inline-flex; align-items: center; gap: 0.5rem; }
  .styled { display: flex; align-items: center; gap: 0.625rem; width: 100%; border: 0; border-radius: 0.8125rem; background: var(--soft); padding: 0.5625rem 0.6875rem; } .styled:hover { background: var(--softer); } .styled span { display: flex; } .styled i { width: 1.375rem; height: 1.375rem; border-radius: 50%; margin-right: -0.4375rem; box-shadow: 0 0 0 2px var(--dialog), inset 0 0 0 1px rgb(128 128 128 / 0.4); } .styled b { flex: 1; text-align: left; margin-left: 0.5rem; font-weight: 600; } .styled :global(svg) { width: 1rem; }
  .acts { display: flex; flex-wrap: wrap; gap: 2px; margin: 0.5rem 0 0 -0.375rem; }
  .pair { margin-top: 0.5rem; }
  .pair input { width: 5rem; flex: 1; }
  .aligns .seg { flex: 1; }
  .aligns .seg button { padding: 0 2px; }
  .label { margin: 0.875rem 0 0.5rem; font-size: 0.7812rem; font-weight: 600; color: var(--muted); }
  .pins { display: grid; grid-template-columns: 1fr 1fr; gap: 0.5rem; }
  .grid1 { display: grid; gap: 0.5rem; }
  .pinbox { position: relative; background: var(--field); box-shadow: inset 0 0 0 1px var(--field-line); border-radius: 0.6875rem; }
  .pinbox u { position: absolute; inset: 1.5rem 2.125rem; border: 1.5px solid var(--steel); border-radius: 0.3125rem; pointer-events: none; }
  .pinbox button { position: absolute; border: 0; background: none; padding: 0; display: grid; place-items: center; }
  .pinbox s { display: block; border-radius: 2px; background: var(--softer); width: 0.1875rem; height: 0.8125rem; }
  .pinbox .left s, .pinbox .right s { width: 1.1875rem; height: 0.1875rem; }
  .pinbox button:hover s { background: var(--steel); }
  .pinbox [aria-pressed="true"] s { background: var(--mark); }
  .pinbox .top, .pinbox .bottom { left: 2.125rem; right: 2.125rem; height: 1.5rem; top: 0; }
  .pinbox .bottom { top: auto; bottom: 0; }
  .pinbox .left, .pinbox .right { top: 1.25rem; bottom: 1.25rem; width: 2rem; left: 1px; }
  .pinbox .right { left: auto; right: 1px; }
  .kinds { margin-bottom: 0.5rem; }
  .kinds button { flex: 1 1 auto; padding-inline: 0.4375rem; font-size: 0.8125rem; gap: 0.3125rem; }
  .kinds :global(svg) { width: 0.9375rem; height: 0.9375rem; }
  .cut { margin-top: 0.625rem; display: grid; gap: 0.5rem; justify-items: start; } .cut .row { width: 100%; }
  .gap { margin-top: 0.5rem; }
  .read { display: flex; align-items: center; gap: 0.5rem; margin: 0.375rem 0 0.5rem !important; }
  .read i { width: 0.5rem; height: 0.5rem; border-radius: 50%; background: var(--good); flex: none; }
  .poor { color: var(--danger); }
  .poor i { background: var(--danger); }
  .name { width: 5.25rem; flex: none; }
  .num { width: 2.625rem; flex: none; text-align: right; font-variant-numeric: tabular-nums; }
  .check { margin: 0; gap: 0.375rem; white-space: nowrap; font-size: 0.8125rem; }
  .wide { flex: 1; }
  .stop { margin-top: 0.5rem; }
  .stop .row { padding-left: 5rem; margin-top: 0.25rem; }
</style>
