<script lang="ts">
  import ColorField from "./ColorField.svelte";
  import { editor } from "./editor.svelte";
  import Icon from "./Icon.svelte";
  import { type Align, find, type Look, moveNodes, possibleParents, readableOn } from "./model";
  import NumberField from "./NumberField.svelte";

  const ALIGN: [Align, string][] = [
    ["left", "Align left"], ["center", "Align centre"], ["right", "Align right"],
    ["top", "Align top"], ["middle", "Align middle"], ["bottom", "Align bottom"],
  ];
  const BOARDS: [string, number, number, string][] = [
    ["Animation", 800, 560, "animated"], ["Phone", 390, 844, "app"], ["Desktop", 1440, 900, "app"],
    ["Button", 320, 160, "component"], ["Square post", 1080, 1080, "animated"],
  ];
  const n = $derived(editor.one);
  const parents = $derived(n ? possibleParents(editor.doc, n.id) : []);

  /** Change one or more looks at once. Undefined removes the property. */
  function set(patch: Partial<Look>) {
    editor.change((d) => {
      for (const id of editor.selection) {
        const look = find(d, id)!.look as unknown as Record<string, unknown>;
        for (const [k, v] of Object.entries(patch)) v === undefined ? delete look[k] : (look[k] = v);
      }
    }, "look " + ("text" in patch ? "text" : Object.keys(patch).join()));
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

{#if n}
  <section class="section">
    <h2>Position and size</h2>
    <div class="grid2">
      <NumberField label="X" name="Centre X" value={n.look.x} set={(v) => moveTo(v, n.look.y)} />
      <NumberField label="Y" name="Centre Y" value={n.look.y} set={(v) => moveTo(n.look.x, v)} />
      <NumberField label="W" name="Width" min={1} value={n.look.width} set={(width) => set({ width })} />
      <NumberField label="H" name="Height" min={1} value={n.look.height} set={(height) => set({ height })} />
      <NumberField label="Turn °" name="Rotation in degrees" value={n.look.rotation ?? 0} set={(v) => set({ rotation: v || undefined })} />
      {#if n.type === "rect"}<NumberField label="Corner" name="Corner radius" min={0} value={n.look.cornerRadius ?? 0} set={(cornerRadius) => set({ cornerRadius })} />{/if}
    </div>
  </section>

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
      </div>
    {/if}
  </section>
{/if}

{#if editor.selected.length}
  {@const look = editor.selected[0].look}
  <section class="section">
    <h2>{editor.one ? "Colour" : `Colour of ${editor.selected.length} layers`}</h2>
    {#if editor.selected.some((s) => s.type !== "text")}
      <ColorField label="Fill" optional value={look.fill} set={(fill) => set({ fill })} />
      <ColorField label="Outline" optional value={look.stroke} set={(stroke) => set({ stroke, strokeWidth: stroke ? look.strokeWidth || 2 : undefined })} />
      {#if look.stroke}<div class="row"><NumberField label="Outline width" min={0} value={look.strokeWidth ?? 0} set={(strokeWidth) => set({ strokeWidth })} /></div>{/if}
    {/if}
    {#if look.text}<ColorField label="Text" value={look.textColor ?? "#1D1B29"} set={(textColor) => set({ textColor })} />{/if}
    <label class="row"><span class="name">Opacity</span>
      <input type="range" min="0" max="1" step="0.01" aria-label="Opacity" value={look.opacity ?? 1} oninput={(e) => set({ opacity: +e.currentTarget.value })} />
      <span class="num">{Math.round((look.opacity ?? 1) * 100)}%</span>
    </label>
  </section>
{/if}

{#if n}
  <section class="section">
    <h2>Attached to</h2>
    <label class="field">
      <select aria-label="Attached to" value={n.rig?.parent ?? ""} onchange={(e) => attach(e.currentTarget.value)}>
        <option value="">Nothing</option>
        {#each parents as p (p.id)}<option value={p.id}>{p.name ?? p.id}</option>{/each}
      </select>
    </label>
    {#if n.rig}
      <div class="row">
        <NumberField label="Look shift" name="How far it shifts when looking" value={n.rig.look ?? 0} set={(v) => editor.change((d) => { find(d, n.id)!.rig!.look = v; })} />
        <label class="row check"><input type="checkbox" checked={n.rig.blink ?? false} onchange={(e) => { const blink = e.currentTarget.checked; editor.change((d) => { find(d, n.id)!.rig!.blink = blink; }); }} /> Blinks</label>
      </div>
    {/if}
    <p class="hint">It moves and squashes with what it's attached to. Good for eyes, ears and labels.</p>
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
        <select aria-label="Board preset" value="" onchange={(e) => { const b = BOARDS[+e.currentTarget.value]; e.currentTarget.value = ""; board({ width: b[1], height: b[2], type: b[3] }); }}>
          <option value="" disabled>Choose a size</option>
          {#each BOARDS as [name, w, h], i}<option value={i}>{name}, {w} × {h}</option>{/each}
        </select>
      </label>
    </div>
    <div class="gap"><ColorField label="Background" value={editor.doc.board.background ?? "#FFFFFF"} set={(background) => board({ background })} /></div>
  </section>
  <section class="section"><p class="hint">Select something to change it.</p></section>
{/if}

<style>
  .aligns { justify-content: space-between; gap: 4px; }
  .gap { margin-top: 8px; }
  .name { width: 74px; flex: none; }
  .num { width: 38px; text-align: right; font-variant-numeric: tabular-nums; }
  .check { margin: 0; gap: 6px; white-space: nowrap; }
  .wide { flex: 1; }
</style>
