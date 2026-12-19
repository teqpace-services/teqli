<script lang="ts">
  import MeshEditor from "./MeshEditor.svelte";
  import { pageMm } from "../../../bindings/render/print.js";
  import ColorField from "./ColorField.svelte";
  import EffectsSection from "./EffectsSection.svelte";
  import TokensSection from "./TokensSection.svelte";
  import { contrast } from "./looks";
  import { editor } from "./editor.svelte";
  import Icon from "./Icon.svelte";
  import { instanceOf, mainOf, resizeTo, rotateTo, snapshot, variantsOf } from "./compose";
  import { type Align, find, type Gradient, holderOf, holds, type Layout, type Look, moveNodes, type Pin, type PinTo, possibleParents, readableOn, withParts } from "./model";
  import { readFont } from "./media";
  import { pickFiles } from "./files";
  import { type Size, SIZES } from "./templates";
  import { STYLES } from "./teqons";
  import NumberField from "./NumberField.svelte";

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
    editor.change((d) => {
      const node = find(d, n!.id)!;
      if (node.layout) node.layout.hug = false;
      if (node.type === "text" && patch.width) node.look.wrap = true;
      resizeTo(d, snapshot(d, node.id), patch);
    }, "size");
  };
  const own = (f: (x: NonNullable<typeof n>) => void, tag = "") => editor.change((d) => f(find(d, n!.id)!), tag);
  const layout = (patch: Partial<Layout>) => own((x) => Object.assign(x.layout!, patch), "layout " + Object.keys(patch));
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
    const ratio = contrast(k.textColor ?? "#1D1B29", back), need = (k.fontSize ?? 16) >= 24 || ((k.fontSize ?? 16) >= 18.6 && (k.fontWeight ?? 400) >= 700) ? 3 : 4.5;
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
  const board = (patch: object) => editor.change((d) => Object.assign(d.board, patch), "board " + Object.keys(patch).join());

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
</script>

{#if editor.selected.length}
  <section class="section">
    <div class="row aligns">
      {#each ALIGN as [how, label]}
        <button class="btn icon" title={label} aria-label={label} onclick={() => editor.align(how)}><Icon name={how as "left"} /></button>
      {/each}
    </div>
  </section>
{/if}

{#if editor.simple && editor.selected.length}
  <section class="section">
    <div class="row wrap">
      <button class="btn" onclick={() => editor.order("up")}>Forward</button>
      <button class="btn" onclick={() => editor.order("down")}>Back</button>
      <button class="btn" onclick={editor.duplicate}>Copy</button>
      <button class="btn" onclick={editor.remove}>Delete</button>
    </div>
  </section>
{/if}

{#if n}
  {#if !editor.simple}
  <section class="section">
    <h2>Position and size</h2>
    <div class="grid2">
      <NumberField label="X" name="Centre X" value={n.look.x} set={(v) => moveTo(v, n.look.y)} />
      <NumberField label="Y" name="Centre Y" value={n.look.y} set={(v) => moveTo(n.look.x, v)} />
      <NumberField label="W" name="Width" min={1} value={n.look.width} set={(width) => size({ width })} />
      <NumberField label="H" name="Height" min={1} value={n.look.height} set={(height) => size({ height })} />
      <NumberField label="Turn °" name="Rotation in degrees" value={n.look.rotation ?? 0} set={(v) => editor.rotate(n.id, v)} />
      {#if n.type === "rect" || n.type === "frame" || n.type === "image"}<NumberField label="Corner" name="Corner radius" min={0} value={n.look.cornerRadius ?? 0} set={(cornerRadius) => set({ cornerRadius })} />{/if}
    </div>
  </section>
  {/if}

  {#if !part && !editor.simple}
  <section class="section">
    <div class="row wrap">
      <button class="btn" title="Group (⌘G)" onclick={() => editor.group("group")}>Group</button>
      <button class="btn" onclick={() => editor.group("frame")}>Frame it</button>
      {#if holds(n) && !n.instance && !n.component}<button class="btn" title="Ungroup (⇧⌘G)" onclick={() => editor.ungroup()}>Ungroup</button>{/if}
      {#if !n.component && !n.instance}<button class="btn" onclick={() => editor.makeComponent()}>Make component</button>{/if}
      {#if !n.layout && !n.instance}<button class="btn" title="Auto-layout (⇧A)" onclick={() => editor.addLayout()}>Auto-layout</button>{/if}
      {#if n.type === "path" || n.type === "rect" || n.type === "ellipse"}<button class="btn" onclick={() => editor.editPoints(n.id)}>Edit points</button>{/if}
      {#if withParts(editor.doc, [n.id]).some((p) => p.mask) || editor.doc.nodes?.some((p) => p.mask === n.id)}<button class="btn" onclick={() => editor.unmask()}>Remove mask</button>{/if}
      {#if n.type === "path"}<button class="btn" onclick={() => editor.simplify()}>Simplify</button>{/if}
    </div>
  </section>
  {/if}

  {#if editor.simple}{:else if n.component}
    <section class="section">
      <h2>Main component</h2>
      <div class="grid2">
        <label class="field"><span>Name</span><input aria-label="Component name" value={n.component.set} onchange={(e) => { const was = n.component!.set, to = e.currentTarget.value.trim(); if (to) editor.change((d) => { for (const x of d.nodes!) if (x.component?.set === was) x.component.set = to; }); }} /></label>
        <label class="field"><span>Variant</span><input aria-label="Variant name" value={n.component.variant} onchange={(e) => { const to = e.currentTarget.value.trim(); if (to) own((x) => { x.component!.variant = to; }); }} /></label>
      </div>
      <div class="row gap"><button class="btn" onclick={() => editor.addVariant()}>Add variant</button><button class="btn" onclick={() => editor.place(n)}>Place a copy</button></div>
      <p class="hint">Copies follow every change made here.</p>
    </section>
  {:else if inst}
    {@const main = mainOf(editor.doc, inst)}
    <section class="section">
      <h2>Copy of {main?.component?.set}</h2>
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
    </section>
  {/if}

  {#if n.type === "frame" && !inst && !editor.simple}
    <section class="section">
      <h2>Frame</h2>
      <label class="row"><input type="checkbox" checked={n.clip ?? false} onchange={(e) => { const clip = e.currentTarget.checked; own((x) => { if (clip) x.clip = true; else delete x.clip; }); }} /> Hide what goes outside it</label>
      {#if n.layout}
        {@const l = n.layout}
        <div class="grid2 gap">
          <label class="field"><select aria-label="Layout direction" value={l.direction} onchange={(e) => layout({ direction: e.currentTarget.value as "row" })}><option value="row">In a row</option><option value="column">In a column</option></select></label>
          <NumberField label="Gap" value={l.gap} set={(gap) => layout({ gap })} />
          <NumberField label="Sides" name="Padding left and right" min={0} value={l.padding[0]} set={(v) => layout({ padding: [v, l.padding[1]] })} />
          <NumberField label="Top" name="Padding top and bottom" min={0} value={l.padding[1]} set={(v) => layout({ padding: [l.padding[0], v] })} />
          <label class="field"><span>Line up</span><select aria-label="Line up" value={l.align} onchange={(e) => layout({ align: e.currentTarget.value as "start" })}><option value="start">Start</option><option value="center">Centre</option><option value="end">End</option></select></label>
          <label class="field"><span>Pack</span><select aria-label="Pack" disabled={l.hug} value={l.justify} onchange={(e) => layout({ justify: e.currentTarget.value as "start" })}><option value="start">Start</option><option value="center">Centre</option><option value="end">End</option><option value="between">Spread out</option></select></label>
        </div>
        <div class="row gap wrap">
          <label class="row check"><input type="checkbox" checked={l.hug ?? false} onchange={(e) => layout({ hug: e.currentTarget.checked })} /> Fits its contents</label>
          <label class="row check"><input type="checkbox" disabled={l.hug} checked={l.wrap ?? false} onchange={(e) => layout({ wrap: e.currentTarget.checked })} /> New line when full</label>
          <button class="btn" onclick={() => own((x) => { delete x.layout; })}>Remove auto-layout</button>
        </div>
      {/if}
    </section>
  {/if}

  {#if holder?.type === "frame" && !part && !editor.simple}
    <section class="section">
      <h2>In {holder.name}</h2>
      {#if holder.layout}
        {@const row = holder.layout.direction === "row"}
        <label class="row"><input type="checkbox" disabled={holder.layout.hug} checked={n.pin?.grow ?? false} onchange={(e) => pin({ grow: e.currentTarget.checked || undefined })} /> Fills the space left {row ? "across" : "down"}</label>
        <label class="row"><input type="checkbox" checked={n.pin?.stretch ?? false} onchange={(e) => pin({ stretch: e.currentTarget.checked || undefined })} /> As {row ? "tall" : "wide"} as the frame</label>
      {:else}
        <div class="grid2">
          {#each ["x", "y"] as const as axis, i}
            <label class="field"><select aria-label={i ? "Stays at, up and down" : "Stays at, side to side"} value={n.pin?.[axis] ?? "start"} onchange={(e) => pin({ [axis]: e.currentTarget.value as PinTo })}>{#each PINS as p}<option value={p[0]}>{p[1 + i]}</option>{/each}</select></label>
          {/each}
        </div>
        <p class="hint">What it keeps to when the frame changes size.</p>
      {/if}
    </section>
  {/if}

  {#if n.look.icon}
    {@const icon = n.look.icon}
    <section class="section">
      <h2>Icon: {icon.name}</h2>
      <div class="grid2">
        <label class="field"><select aria-label="Style of this icon" value={icon.style} onchange={(e) => editor.changeIcon(n.id, { style: e.currentTarget.value })}>{#each STYLES as [id, name]}<option value={id}>{name}</option>{/each}</select></label>
        <label class="field"><select aria-label="Weight of this icon" value={icon.weight ?? "regular"} onchange={(e) => editor.changeIcon(n.id, { weight: e.currentTarget.value })}><option value="thin">Thin</option><option value="regular">Regular</option><option value="bold">Bold</option></select></label>
      </div>
      <div class="row gap"><label class="row check"><input type="checkbox" checked={icon.tile ?? false} onchange={(e) => editor.changeIcon(n.id, { tile: e.currentTarget.checked })} /> On a tile</label>
        <label class="row check"><input type="checkbox" checked={icon.corners === "sharp"} onchange={(e) => editor.changeIcon(n.id, { corners: e.currentTarget.checked ? "sharp" : "round" })} /> Sharp</label>
        <button class="btn" onclick={() => (editor.panel = "insert")}>Swap…</button></div>
    </section>
  {:else if n.look.mesh}
    <section class="section"><h2>Soft colours</h2><MeshEditor node={n} /></section>
  {:else if n.type === "image"}
    {@const focus = n.look.focus ?? [0.5, 0.5]}
    <section class="section">
      <h2>Image</h2>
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
      <div class="cut"><button class="btn" title="For a subject on one even colour" onclick={() => editor.cutOut(n.id, reach)}>Cut out plain background</button>
        <label class="row"><span class="name">How much</span><input type="range" min="0" max="0.8" step="0.05" aria-label="How much background to cut out" bind:value={reach} /></label></div>
    </section>
  {/if}

  {#if n.type !== "group" && n.type !== "image" && n.type !== "teqon"}
  <section class="section">
    <h2>Text</h2>
    <textarea id="node-text" rows="2" aria-label="Text" placeholder={n.type === "text" ? "Text" : "Add a label"} value={n.look.text ?? ""}
      oninput={(e) => label(e.currentTarget.value)}></textarea>
    {#if n.look.text}
      <div class="grid2 gap">
        <NumberField label="Size" name="Text size" min={1} value={n.look.fontSize ?? 16} set={(fontSize) => set({ fontSize })} />
        <label class="field"><span>Weight</span>
          <select aria-label="Text weight" value={String(n.look.fontWeight ?? 400)} onchange={(e) => set({ fontWeight: +e.currentTarget.value })}>
            <option value="400">Regular</option><option value="500">Medium</option><option value="600">Semibold</option><option value="700">Bold</option><option value="900">Black</option>
          </select>
        </label>
        <label class="field"><select aria-label="Font" value={n.look.font ?? ""} onchange={(e) => { const v = e.currentTarget.value; if (v === "+") { e.currentTarget.value = n.look.font ?? ""; addFont(); } else set({ font: v || undefined }); }}>
          <option value="">System font</option>
          {#each [...new Set([...(editor.doc.fonts ?? []).map((f) => f.family), ...(n.look.font ? [n.look.font] : [])])] as f}<option value={f}>{f}</option>{/each}
          <option value="+">Add a font file…</option>
        </select></label>
        <label class="field"><select aria-label="Text side" value={n.look.align ?? "center"} onchange={(e) => set({ align: e.currentTarget.value === "center" ? undefined : (e.currentTarget.value as "left") })}><option value="left">Left</option><option value="center">Centre</option><option value="right">Right</option></select></label>
        {#if !editor.simple}<NumberField label="Line" name="Line height" min={0.5} max={5} step={0.05} value={n.look.lineHeight ?? 1.25} set={(v) => set({ lineHeight: v === 1.25 ? undefined : v })} />
        <label class="row check"><input type="checkbox" checked={n.look.wrap ?? false} onchange={(e) => set({ wrap: e.currentTarget.checked || undefined })} /> New line at edge</label>
        <NumberField label="Spacing" name="Letter spacing" step={0.5} value={n.look.letterSpacing ?? 0} set={(v) => set({ letterSpacing: v || undefined })} />{/if}
      </div>
      {#if n.type === "text"}
        {#if n.look.textPath}<div class="row gap"><button class="btn" onclick={() => set({ textPath: undefined })}>Take it off the path</button></div>
        {:else if !n.look.wrap}<label class="row gap"><span class="name">Curve</span><input type="range" min="-360" max="360" step="5" aria-label="Curve" value={n.look.curve ?? 0} oninput={(e) => set({ curve: +e.currentTarget.value || undefined })} ondblclick={() => set({ curve: undefined })} /><span class="num">{n.look.curve ?? 0}°</span></label>{/if}
      {/if}
    {/if}
  </section>
  {/if}
{:else if editor.selected.length > 1 && !editor.simple}
  <section class="section">
    <div class="row wrap">
      <button class="btn" title="Group (⌘G)" onclick={() => editor.group("group")}>Group</button>
      <button class="btn" onclick={() => editor.group("frame")}>Frame them</button>
      <button class="btn" title="Auto-layout (⇧A)" onclick={() => editor.addLayout()}>Auto-layout</button>
    </div>
    <div class="row wrap gap">
      <button class="btn" onclick={() => editor.combine("unite")}>Unite</button>
      <button class="btn" title="Cut the others out of the one at the back" onclick={() => editor.combine("subtract")}>Subtract</button>
      <button class="btn" onclick={() => editor.combine("intersect")}>Intersect</button>
      <button class="btn" title="Keep only where they don't overlap" onclick={() => editor.combine("exclude")}>Exclude</button>
    </div>
    <div class="row wrap gap">
      <button class="btn" title="Show the layers only inside the one in front" onclick={() => editor.mask()}>Mask with front</button>
      {#if editor.selected.length === 2 && editor.selected.filter((s) => s.type === "text").length === 1}<button class="btn" onclick={() => editor.textOnPath()}>Text along shape</button>{/if}
      {#if editor.selected.length === 2}<button class="btn" title="Add the shapes in between" onclick={() => editor.blend(steps)}>Blend, {steps} steps</button><input type="range" min="1" max="30" aria-label="Steps in the blend" bind:value={steps} />{/if}
    </div>
  </section>
{/if}

{#if editor.selected.length}
  {@const look = editor.selected[0].look}
  <section class="section">
    <h2>{editor.one ? "Colour" : `Colour of ${editor.selected.length} layers`}</h2>
    {#if editor.selected.some((s) => s.type !== "text" && s.type !== "group")}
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
        <div class="row"><button class="btn" onclick={() => gradient({ stops: [...g.stops, { at: 1, color: g.stops.at(-1)!.color }] })}>Add colour</button><button class="btn" onclick={() => set({ gradient: undefined, fill: look.fill ?? g.stops[0].color.slice(0, 7) })}>Plain colour</button></div>
      {:else}
        {#if !(n?.type === "image" && !look.icon)}<ColorField label={look.icon ? "Main" : "Fill"} prop="fill" optional={!look.icon} value={look.fill} set={(fill) => set({ fill })} />{/if}
        {#if drawn}<div class="row"><button class="btn" onclick={() => set({ gradient: { type: "linear", angle: 90, stops: [{ at: 0, color: look.fill ?? "#BC2229" }, { at: 1, color: "#011B33" }] } })}>Use a gradient</button>{#if n && !editor.simple && !n.mask && !n.rig}<button class="btn" onclick={() => editor.softColours(n.id)}>Soft colours</button>{/if}</div>{/if}
      {/if}
      {#if look.icon}<ColorField label="Accent" prop="stroke" value={look.stroke} set={(stroke) => set({ stroke })} />
      {:else}<ColorField label="Outline" prop="stroke" optional value={look.stroke} set={(stroke) => set({ stroke, strokeWidth: stroke ? look.strokeWidth || 2 : undefined })} />
      {#if look.stroke}<div class="row"><NumberField label="Outline width" min={0} value={look.strokeWidth ?? 0} set={(strokeWidth) => set({ strokeWidth })} />
        {#if n?.type === "path"}<label class="field"><select aria-label="Line ends" value={look.cap ?? "butt"} onchange={(e) => set({ cap: e.currentTarget.value as "round", join: e.currentTarget.value === "round" ? "round" : undefined })}><option value="butt">Flat ends</option><option value="round">Round ends</option><option value="square">Square ends</option></select></label>{/if}</div>
        <label class="field gap"><select aria-label="Line style" value={dashOf(look)} onchange={(e) => { const w = look.strokeWidth || 2, v = e.currentTarget.value; set(v === "dots" ? { dash: [0, w * 2], cap: "round" } : { dash: v === "dashes" ? [w * 3, w * 2] : undefined, ...(look.cap === "round" && look.dash?.[0] === 0 ? { cap: undefined } : {}) }); }}><option value="">Solid line</option><option value="dashes">Dashes</option><option value="dots">Dots</option></select></label>{/if}
      {/if}
    {/if}
    {#if look.text}<ColorField label="Text" prop="textColor" value={look.textColor ?? "#1D1B29"} set={(textColor) => set({ textColor })} />
      {#if readable}<p class="hint" class:poor={!readable.ok}>{readable.ok ? "Easy to read" : "Hard to read"}: contrast {readable.ratio.toFixed(1)} to 1{readable.ok ? "" : `, aim for ${readable.need} or more`}.</p>{/if}
      <ColorField label="Letter edge" optional value={look.textStroke} set={(textStroke) => set({ textStroke, textStrokeWidth: textStroke ? look.textStrokeWidth ?? 2 : undefined })} />
      {#if look.textStroke}<div class="row"><NumberField label="Edge width" min={0} max={100} value={look.textStrokeWidth ?? 1} set={(textStrokeWidth) => set({ textStrokeWidth })} /></div>{/if}{/if}
    <label class="row"><span class="name">Opacity</span>
      <input type="range" min="0" max="1" step="0.01" aria-label="Opacity" value={look.opacity ?? 1} oninput={(e) => set({ opacity: +e.currentTarget.value })} />
      <span class="num">{Math.round((look.opacity ?? 1) * 100)}%</span>
    </label>
  </section>
  {#if n?.type !== "group" && !editor.simple}<EffectsSection {look} colours={editor.selected.some((s) => s.type === "image")} />{/if}
{/if}

{#if n && !holder && !part && !editor.simple}
  <section class="section">
    <h2>Attached to</h2>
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
  </section>
{/if}

{#if !editor.selected.length}
  <section class="section">
    <h2>Board</h2>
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
    {#if editor.doc.board.type === "print"}<p class="hint">{pageMm(editor.doc).map((v) => +v.toFixed(1)).join(" × ")} mm when printed. The outer line is the bleed, the inner one the safe area for words. Save it with Export, PDF for a print shop.</p>{/if}
    <div class="gap"><ColorField label="Background" prop="background" value={editor.doc.board.background ?? "#FFFFFF"} set={(background) => board({ background })} /></div>
  </section>
  {#if !editor.simple}<TokensSection />
  {:else if editor.doc.tokens?.some((t) => t.type === "color")}
    <section class="section">
      <h2>Colours of this design</h2>
      {#each editor.doc.tokens as t, i (t.id)}{#if t.type === "color"}<ColorField label={t.name ?? t.id} value={String(t.value)} set={(v) => editor.change((d) => { d.tokens![i].value = v!; }, `token ${t.id}`)} />{/if}{/each}
      <p class="hint">Change one and everything that uses it follows.</p>
    </section>
  {/if}
  <section class="section"><p class="hint">Select something to change it.</p></section>
{/if}

<style>
  .cut { margin-top: 10px; }
  .aligns { justify-content: space-between; gap: 4px; }
  .gap { margin-top: 8px; }
  .poor { color: var(--red); }
  .name { width: 74px; flex: none; }
  .num { width: 38px; text-align: right; font-variant-numeric: tabular-nums; }
  .check { margin: 0; gap: 6px; white-space: nowrap; }
  .wide { flex: 1; }
  .stop { margin-top: 8px; }
  .stop .row { padding-left: 82px; margin-top: 4px; }
</style>
