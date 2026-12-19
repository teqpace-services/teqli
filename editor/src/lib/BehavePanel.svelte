<script lang="ts">
  import AliveList from "./AliveList.svelte";
  import ConditionSelect from "./ConditionSelect.svelte";
  import { editor } from "./editor.svelte";
  import Icon from "./Icon.svelte";
  import {
    type Action, type Behavior, type BehaviorBlock, type BehaviorType, find, type Input, type Mood, PRESETS, RECIPES,
    removeInput, renameInput, type Rule, sliders, type Sliders,
  } from "./model";
  import { instanceOf } from "./compose";
  import NumberField from "./NumberField.svelte";
  import StatesSection from "./StatesSection.svelte";

  const TRAITS: [keyof Sliders, string][] = [
    ["energy", "Energy"], ["curiosity", "Curiosity"], ["shyness", "Shyness"], ["playfulness", "Playfulness"], ["calm", "Calm"],
  ];
  // `param` is the one number worth showing; `auto` is what the core uses when it isn't set.
  const KINDS: { type: BehaviorType; name: string; about: string; param?: "wander" | "radius" | "gap" | "amount"; label?: string; auto?: number }[] = [
    { type: "idle", name: "Idle", about: "Small drifts and blinks", param: "wander", label: "Drift" },
    { type: "breathe", name: "Breathe", about: "Slow swell at rest", param: "amount", label: "Strength", auto: 1 },
    { type: "attention", name: "Look", about: "Turns its eyes to the pointer", param: "radius", label: "Notices within" },
    { type: "follow", name: "Follow", about: "Moves toward the pointer", param: "gap", label: "Keeps a gap of", auto: 70 },
    { type: "avoid", name: "Avoid", about: "Runs from the pointer", param: "radius", label: "Keeps away by", auto: 90 },
    { type: "squash", name: "Squash", about: "Stretches as it moves", param: "amount", label: "Strength", auto: 1 },
  ];
  const ACTIONS: [string, string, Action][] = [
    ["pop", "squash", { pop: 1 }],
    ["emit", "tell the app…", { emit: "pressed" }],
    ["state", "set its state to…", { state: "active" }],
    ["enable", "turn on…", { enable: "follow" }],
    ["disable", "turn off…", { disable: "follow" }],
    ["impulse", "get a push", { impulse: [0, -300] }],
    ["play", "play the timeline…", { play: "" }],
    ["stop", "stop the timeline…", { stop: "" }],
  ];

  const n = $derived(editor.one);
  const from = $derived(n && !n.component ? instanceOf(editor.doc, n) : undefined);
  const timelines = $derived(editor.doc.timelines ?? []);
  const actions = $derived(ACTIONS.filter(([k]) => timelines.length || (k !== "play" && k !== "stop")));
  const fresh = (k: string): Action => {
    const a = JSON.parse(JSON.stringify(ACTIONS.find(([x]) => x === k)![2]));
    if (k === "play" || k === "stop") a[k] = timelines[0].id;
    return a;
  };
  const b = $derived(n?.behavior);
  const MOODS: [Mood, string, string][] = [["excited", "Excited", "Attention and presses wind it up."], ["bored", "Bored", "Left alone for half a minute, it slows down."], ["tired", "Tired", "Too much excitement wears it out, until it has rested."]];
  const moods = $derived(MOODS.map(([m]) => m).filter((m) => b?.moods?.[m]));
  const traits = $derived(sliders(b?.personality));
  const ids = $derived((b?.behaviors ?? []).map((x) => x.id ?? x.type));

  const edit = (f: (b: BehaviorBlock) => void, tag = "") => editor.change((d) => f((find(d, n!.id)!.behavior ??= {})), tag);
  const behavior = (type: BehaviorType) => b?.behaviors?.find((x) => x.type === type);

  function toggle(type: BehaviorType, on: boolean) {
    edit((b) => {
      const at = (b.behaviors ??= []).findIndex((x) => x.type === type);
      if (on && at < 0) b.behaviors.push({ type });
      else if (!on && at >= 0) b.behaviors.splice(at, 1);
    });
  }
  const param = (type: BehaviorType, patch: Partial<Behavior>) =>
    edit((b) => Object.assign(b.behaviors!.find((x) => x.type === type)!, patch));
  const rule = (i: number, f: (r: Rule) => void) => edit((b) => f(b.rules![i]));
  const actionKey = (a: Action) => Object.keys(a)[0];

  function addInput(type: Input["type"]) {
    editor.change((d) => {
      const taken = new Set(d.inputs!.map((i) => i.id));
      let id: string = type === "boolean" ? "on" : type === "number" ? "amount" : "go";
      for (let k = 2; taken.has(id); k++) id = id.replace(/\d*$/, String(k));
      d.inputs!.push({ id, type, ...(type === "trigger" ? {} : { default: type === "boolean" ? false : 0 }) });
    });
  }
  function rename(i: Input, el: HTMLInputElement) {
    const to = el.value.trim();
    if (to === i.id) return;
    let ok = false;
    editor.change((d) => { ok = renameInput(d, i.id, to); });
    if (!ok) {
      el.value = i.id;
      editor.undo();
      editor.say(to ? `"${to}" is already in use. Pick another name.` : "An input needs a name.");
    }
  }
</script>

{#if n && from}
  <section class="section">
    <h2>From its component</h2>
    <p class="hint">This copy behaves like its main component. Change it there and every copy follows.</p>
    <div class="row">
      <button class="btn" onclick={() => { editor.inside = ""; editor.select([from.instance!.of]); }}>Go to main</button>
      {#if n === from}<button class="btn" onclick={() => editor.detach()}>Detach this copy</button>{/if}
    </div>
  </section>
{:else if n && !b}
  <section class="section">
    <h2>Bring it to life</h2>
    <p class="hint">Pick a starting point. You can change everything after.</p>
    {#each RECIPES as r (r.id)}
      <button class="recipe" onclick={() => edit((b) => Object.assign(b, r.block()))}><b>{r.name}</b><span>{r.about}</span></button>
    {/each}
  </section>
  <AliveList node={n} />
{:else if n && b}
  <section class="section">
    <h2>Personality</h2>
    <div class="chips">
      {#each Object.keys(PRESETS) as p}
        <button class="btn" class:on={b.personality?.preset === p} aria-pressed={b.personality?.preset === p} onclick={() => edit((b) => { b.personality = { preset: p }; })}>{p}</button>
      {/each}
    </div>
    {#each TRAITS as [key, name]}
      <label class="row trait"><span class="name">{name}</span>
        <input type="range" min="0" max="1" step="0.01" aria-label={name} value={traits[key]}
          oninput={(e) => { const v = +e.currentTarget.value; edit((b) => { b.personality = { ...b.personality, [key]: v }; }, key); }} />
        <span class="num">{traits[key].toFixed(2)}</span>
      </label>
    {/each}
  </section>

  {#if !editor.simple || b.moods}
    <section class="section">
      <h2>Moods</h2>
      <p class="hint">These come and go with what happens to it, and change how it moves while they last.</p>
      {#each MOODS as [key, name, about]}
        {@const v = b.moods?.[key] ?? 0}
        <label class="row trait" title={about}><span class="name">{name}</span>
          <input type="range" min="0" max="1" step="0.05" aria-label="Can get {key}" value={v}
            oninput={(e) => { const to = +e.currentTarget.value; edit((b) => { const { [key]: _, ...rest } = b.moods ?? {}; b.moods = to ? { ...rest, [key]: to } : rest; if (!Object.keys(b.moods).length) delete b.moods; }, `mood ${key}`); }} />
          <span class="num">{v ? v.toFixed(2) : "off"}</span>
        </label>
        <p class="hint">{about}</p>
      {/each}
    </section>
  {/if}

  <section class="section">
    <h2>Behaviors</h2>
    {#each KINDS as k (k.type)}
      {@const on = behavior(k.type)}
      <label class="row kind"><input type="checkbox" checked={!!on} onchange={(e) => toggle(k.type, e.currentTarget.checked)} /><b>{k.name}</b><span class="hint">{k.about}</span></label>
      {#if on && k.param}
        {@const p = k.param}
        {@const v = on[p] ?? k.auto}
        <div class="row indent">
          {#if v === undefined}
            <button class="btn" onclick={() => param(k.type, { [p]: k.type === "idle" ? 10 : 200 })}>{k.label}: automatic</button>
          {:else}
            <NumberField label={k.label!} name="{k.name}: {k.label}" min={0} step={p === "amount" ? 0.1 : 1} value={v} set={(v) => param(k.type, { [p]: v })} />
          {/if}
        </div>
      {/if}
    {/each}
    <div class="row">
      <label class="field wide"><span>Stays</span>
        <select aria-label="Where it may go" value={typeof b.bounds === "object" ? "area" : (b.bounds ?? "")}
          onchange={(e) => {
            const v = e.currentTarget.value;
            edit((b) => {
              if (v === "area") b.bounds = { x: Math.max(0, n.look.x - 200), y: Math.max(0, n.look.y - 120), width: 400, height: 240 };
              else if (v) b.bounds = "board";
              else delete b.bounds;
            });
          }}>
          <option value="">anywhere</option><option value="board">on the board</option><option value="area">in an area</option>
        </select>
      </label>
    </div>
    {#if typeof b.bounds === "object"}
      {@const area = b.bounds}
      <div class="grid2 gap">
        {#each [["x", "X"], ["y", "Y"], ["width", "W"], ["height", "H"]] as const as [k, label]}
          <NumberField {label} name="Area {k}" value={area[k]} min={k === "x" || k === "y" ? undefined : 1} set={(v) => edit((b) => { b.bounds = { ...(b.bounds as typeof area), [k]: v }; })} />
        {/each}
      </div>
    {/if}
  </section>

  <section class="section">
    <h2>Reactions</h2>
    {#each b.rules ?? [] as r, i}
      <div class="rule">
        <div class="row">
          <div class="wide"><ConditionSelect label="When" press {moods} value={r.when} set={(c) => rule(i, (r) => { r.when = c; })} /></div>
          <button class="btn icon" aria-label="Remove this reaction" title="Remove this reaction" onclick={() => edit((b) => { b.rules!.splice(i, 1); })}><Icon name="trash" /></button>
        </div>
        {#each r.if ?? [] as c, j}
          <div class="row">
            <div class="wide"><ConditionSelect label="and" {moods} value={c} set={(c) => rule(i, (r) => { r.if![j] = c; })} /></div>
            <button class="btn icon" aria-label="Remove this condition" onclick={() => rule(i, (r) => { r.if!.splice(j, 1); if (!r.if!.length) delete r.if; })}><Icon name="trash" /></button>
          </div>
        {/each}
        {#each r.then as a, j}
          {@const put = (a: Action) => rule(i, (r) => { r.then[j] = a; })}
          <div class="row">
            <label class="field wide"><span>{j ? "and" : "then"}</span>
              <select aria-label="Action" value={actionKey(a)} onchange={(e) => put(fresh(e.currentTarget.value))}>
                {#each actions as [k, text]}<option value={k}>{text}</option>{/each}
              </select>
            </label>
            <button class="btn icon" aria-label="Remove this action" onclick={() => rule(i, (r) => { r.then.splice(j, 1); })}><Icon name="trash" /></button>
          </div>
          <div class="row indent">
            {#if "pop" in a}<NumberField label="How hard" min={-3} max={3} step={0.1} value={a.pop} set={(pop) => put({ pop })} />
            {:else if "emit" in a}<label class="field wide"><span>Event</span><input aria-label="Event name" value={a.emit} onchange={(e) => put({ emit: e.currentTarget.value.trim() || "pressed" })} /></label>
            {:else if "state" in a}<label class="field wide"><span>State</span><input aria-label="State to set" value={a.state} onchange={(e) => put({ state: e.currentTarget.value.trim() || "active" })} /></label>
            {:else if "impulse" in a}
              <NumberField label="X" name="Push sideways" value={a.impulse[0]} set={(v) => put({ impulse: [v, a.impulse[1]] })} />
              <NumberField label="Y" name="Push down" value={a.impulse[1]} set={(v) => put({ impulse: [a.impulse[0], v] })} />
            {:else if "play" in a || "stop" in a}
              {@const kind = "play" in a ? "play" : "stop"}
              <label class="field wide"><select aria-label="Timeline to {kind}" value={"play" in a ? a.play : a.stop} onchange={(e) => put({ [kind]: e.currentTarget.value } as unknown as Action)}>
                {#each timelines as t (t.id)}<option value={t.id}>{t.id}</option>{/each}
              </select></label>
            {:else}
              {@const kind = "enable" in a ? "enable" : "disable"}
              {@const id = "enable" in a ? a.enable : a.disable}
              <label class="field wide"><select aria-label="Behavior" value={id} onchange={(e) => put({ [kind]: e.currentTarget.value } as unknown as Action)}>
                {#each [...new Set([...ids, id])] as x}<option value={x}>{KINDS.find((k) => k.type === x)?.name ?? x}{ids.includes(x) ? "" : " (not added)"}</option>{/each}
              </select></label>
            {/if}
          </div>
        {/each}
        <div class="row">
          <button class="btn" onclick={() => rule(i, (r) => { r.then.push({ pop: 1 }); })}>Add action</button>
          <button class="btn" onclick={() => rule(i, (r) => { r.if = [...(r.if ?? []), { hover: true }]; })}>Add condition</button>
        </div>
      </div>
    {/each}
    <button class="btn" onclick={() => edit((b) => { b.rules = [...(b.rules ?? []), { when: { press: true }, then: [{ pop: 1 }] }]; })}>Add reaction</button>
  </section>

  <StatesSection {n} />

  <section class="section">
    <div class="row">
      {#if n.type !== "text" && n.type !== "group"}<button class="btn" onclick={() => editor.addFace()}>Add eyes</button>{/if}
      <button class="btn" onclick={() => editor.change((d) => { delete find(d, n.id)!.behavior; })}>Remove behavior</button>
    </div>
  </section>
{:else}
  <section class="section"><p class="hint">{editor.selected.length ? "Select one layer at a time to give it a behavior." : "Select something to bring it to life."}</p></section>
{/if}

<section class="section">
  <h2>App inputs</h2>
  <p class="hint">Values your app sends in, such as "confirmed". Reactions can wait for them.</p>
  {#each editor.doc.inputs ?? [] as i (i.id)}
    <div class="row">
      <label class="field wide"><input aria-label="Input name" value={i.id} onchange={(e) => rename(i, e.currentTarget)} /><span>{i.type === "boolean" ? "on/off" : i.type}</span></label>
      {#if i.type === "boolean"}
        <label class="row start"><input type="checkbox" checked={!!i.default} onchange={(e) => { const v = e.currentTarget.checked; editor.change((d) => { d.inputs!.find((x) => x.id === i.id)!.default = v; }); }} /> Starts on</label>
      {:else if i.type === "number"}
        <div class="startnum"><NumberField label="Starts" value={Number(i.default ?? 0)} set={(v) => editor.change((d) => { d.inputs!.find((x) => x.id === i.id)!.default = v; })} /></div>
      {/if}
      <button class="btn icon" aria-label="Remove {i.id}" title="Remove, with the reactions that use it" onclick={() => editor.change((d) => removeInput(d, i.id))}><Icon name="trash" /></button>
    </div>
  {/each}
  <div class="row wrap">
    <button class="btn" onclick={() => addInput("boolean")}>Add on/off</button>
    <button class="btn" onclick={() => addInput("number")}>Add number</button>
    <button class="btn" onclick={() => addInput("trigger")}>Add trigger</button>
  </div>
</section>

<style>
  .recipe { display: block; width: 100%; text-align: left; border: 1px solid var(--line); background: none; border-radius: 8px; padding: 10px 12px; margin-top: 8px; }
  .recipe:hover { border-color: var(--navy); background: var(--field); }
  .recipe b, .recipe span { display: block; }
  .recipe span { color: var(--muted); }
  .chips { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 12px; }
  .chips .btn { text-transform: capitalize; }
  .name { width: 74px; flex: none; }
  .num { width: 32px; text-align: right; font-variant-numeric: tabular-nums; }
  .trait { margin-top: 6px; }
  .kind .hint { margin: 0; }
  .indent { padding-left: 23px; }
  .wide { flex: 1; min-width: 0; }
  .gap { margin-top: 8px; }
  .rule { border: 1px solid var(--line); border-radius: 8px; padding: 10px; margin-bottom: 10px; }
  .rule > :global(.row + .row) { margin-top: 6px; }
  .start { margin: 0; gap: 5px; white-space: nowrap; }
  .startnum { width: 104px; }
</style>
