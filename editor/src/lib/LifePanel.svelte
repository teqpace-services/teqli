<script lang="ts">
  import Section from "./Section.svelte";
  import { feel } from "../../../bindings/web/player.js";
  import { ALIVE, type Alive, canStagger, canWrite, depart, enliven, giveLife, iconPresets, leaveOf, LEAVES, lifeName, still } from "./alive";
  import { inputName, isOurs, offered } from "./element-kit";
  import { kindOf as elementKind } from "./elements";
  import ConditionSelect from "./ConditionSelect.svelte";
  import { editor } from "./editor.svelte";
  import Icon from "./Icon.svelte";
  import { OWN } from "./uses";
  import UseSection from "./UseSection.svelte";
  import LinkSection from "./LinkSection.svelte";
  import LayerHead from "./LayerHead.svelte";
  import Moment from "./Moment.svelte";
  import {
    type Action, type Behavior, type BehaviorBlock, type BehaviorType, find, type Input, type Mood, PRESETS,
    removeInput, renameInput, type Rule, sliders, type Sliders,
  } from "./model";
  import { instanceOf, outermost } from "./compose";
  import Moves from "./Moves.svelte";
  import NumberField from "./NumberField.svelte";
  import { panels } from "./panels.svelte";
  import StatesSection from "./StatesSection.svelte";
  import Thumb from "./Thumb.svelte";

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
    ["pop", "pops", { pop: 1 }],
    ["emit", "tells the app", { emit: "pressed" }],
    ["state", "changes to", { state: "active" }],
    ["enable", "starts to", { enable: "follow" }],
    ["disable", "stops trying to", { disable: "follow" }],
    ["impulse", "gets a push", { impulse: [0, -300] }],
    ["play", "plays", { play: "" }],
    ["stop", "stops", { stop: "" }],
    ["set", "switches", { set: "", to: true }],
    ["feel", "buzzes and sounds", { feel: "done" }],
  ];
  const FEELS = [["tap", "a tap"], ["tick", "a tick"], ["done", "it went well"], ["oops", "something went wrong"], ["firm", "a thud"]] as const;

  const n = $derived(editor.one);
  const from = $derived(n && !n.component ? instanceOf(editor.doc, n) : undefined);
  const timelines = $derived((editor.doc.timelines ?? []).filter((t) => !isOurs(editor.doc, t.id)));
  const told = $derived((editor.doc.inputs ?? []).filter((i) => !OWN.test(i.id)));
  const settable = $derived(offered(editor.doc));
  const choices = $derived(ACTIONS.filter(([k]) => k === "set" ? settable.length : timelines.length || (k !== "play" && k !== "stop")));
  const fresh = (k: string): Action => {
    const a = JSON.parse(JSON.stringify(ACTIONS.find(([x]) => x === k)![2]));
    if (k === "play" || k === "stop") a[k] = timelines[0].id;
    if (k === "set") return setTo(settable[0].id);
    return a;
  };
  const kindOf = (id: string) => settable.find((i) => i.id === id)?.type ?? "boolean";
  const setTo = (id: string): Action => ({ set: id, ...(kindOf(id) === "number" ? { by: 1 } : { to: kindOf(id) === "trigger" ? true : "flip" }) } as Action);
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

  // ---- trying one on ---------------------------------------------------------------
  const icon = $derived(n?.look.icon?.name);
  const GROUPS = $derived([...(icon ? ["For this icon"] : []), "Around people", "At rest", "Comes in", ...(n?.element ? [] : ["Goes away"])]);
  let chosen = $state("");
  const group = $derived(GROUPS.includes(chosen) ? chosen : GROUPS[0]);
  const cards = $derived(group === "For this icon" ? [...iconPresets(icon!).fits, ...iconPresets(icon!).rest] : group === "Goes away" ? LEAVES : ALIVE.filter((a) => a.group === group && (!a.writes || canWrite(n)) && (!a.parts || canStagger(editor.doc, n))));
  const now = $derived(n ? (group === "Goes away" ? leaveOf(n)?.name ?? "" : lifeName(n)) : "");
  let timer = 0;
  const tryOn = (p: Alive) => { clearTimeout(timer); editor.trying = p.id; };
  const off = () => { editor.trying = ""; };
  function keep(p: Alive) {
    off();
    editor.change((d) => giveLife(d, n!.id, p));
    // A finger can't point first, so it shows what was chosen for a moment.
    if (panels.phone) { tryOn(p); timer = window.setTimeout(off, 3500); } else editor.say(p.group === "Goes away" ? "It goes when it’s pressed, or when something turns it off. Press Play to try." : `${p.name} it is. Press Play to see it live.`);
  }
  $effect(() => off);

  /** Everything arrives, one after the other, from the back to the front. */
  function all(id: string) {
    const preset = ALIVE.find((a) => a.id === id)!;
    editor.change((d) => outermost(d, d.nodes!.map((x) => x.id)).filter((x) => !x.rig).forEach((x, i, them) => enliven(d, x.id, preset, i * Math.min(1, 12 / them.length))));
    editor.say("Press Play to see it.");
  }
  const moving = $derived((editor.doc.nodes ?? []).filter((x) => x.behavior || x.tracks?.length));
  const called = $derived(!n ? "it" : n.look.icon ? "your icon" : n.type === "text" ? "your words" : n.type === "image" ? "your picture" : n.look.text ? "your button" : "your layer");
</script>

{#snippet tryons()}{#if n}
  <Section title="Try one on" id="tryon">
    {#snippet actions()}{#if now}<button class="btn small" onclick={() => { off(); editor.change((d) => (group === "Goes away" ? depart(d, n.id) : still(d, n.id))); }}>{group === "Goes away" ? "Let it stay" : "Keep it still"}</button>{/if}{/snippet}
    <div class="chips" role="group" aria-label="Kind of life">{#each GROUPS as g}<button class="btn small" class:on={group === g} aria-pressed={group === g} onclick={() => (chosen = g)}>{g}</button>{/each}</div>
    <div class="cards">
      {#each cards as p (p.id)}
        <button class="card" class:now={now === p.name} aria-pressed={now === p.name} onpointerenter={(e) => e.pointerType !== "touch" && tryOn(p)} onpointerleave={(e) => e.pointerType !== "touch" && off()} onfocus={(e) => e.currentTarget.matches(":focus-visible") && tryOn(p)} onblur={off} onclick={() => keep(p)}>
          <span class="art"><span class="demo {p.id}"><Thumb doc={editor.doc} node={n} all size={30} /></span></span><b>{p.name}</b><small>{p.about}</small></button>
      {/each}
    </div>
    <p class="hint">{panels.phone ? "Touch one to keep it." : `Point at one and ${called} ${called === "your words" ? "do" : "does"} it. Click to keep it.`}</p>
  </Section>
{/if}{/snippet}

{#if n && from}
  <LayerHead />
  <Section title="From its component">
    <p class="hint">This copy lives like its main component. Change it there and every copy follows.</p>
    <div class="row">
      <button class="btn" onclick={() => { editor.inside = ""; editor.select([from.instance!.of]); }}>Go to main</button>
      {#if n === from}<button class="btn" onclick={() => editor.detach()}>Detach this copy</button>{/if}
    </div>
  </Section>
{:else if n}
  <LayerHead />
  {#if editor.animating && editor.line}<Moment {n} />{/if}
  {#if editor.many}<LinkSection {n} />{/if}
  {#if n.element}{@const kind = elementKind(n.element.kind)}
    <Section title="What your app can tell it" id="tells">
      {#each kind?.sets ?? [] as [id, says]}<div class="told"><span>{says}</span><button class="btn small" title="Copy this name for your code" onclick={() => navigator.clipboard.writeText(`${n.id}.${id}`).then(() => editor.say("Copied."), () => editor.say("This browser wouldn't copy it."))}>{n.id}.{id}</button></div>{/each}
      <p class="hint">Another layer can do it too. Pick that layer, and let a press on it “switch” {n.name ?? "this"}.</p>
    </Section>
  {:else}<UseSection {n} />{/if}
  {@render tryons()}
  {#if !editor.simple}
  <Section title="What happens" empty={!b?.rules?.length}>
    {#snippet actions()}<button class="tiny" aria-label="Add a sentence" title="Add another thing that happens" onclick={() => edit((b) => { b.rules = [...(b.rules ?? []), { when: { press: true }, then: [{ pop: 1 }] }]; })}><Icon name="plus" /></button>{/snippet}
    {#each b?.rules ?? [] as r, i}
      <div class="rule">
        <span>When</span><ConditionSelect label="When" press {moods} value={r.when} set={(c) => rule(i, (r) => { r.when = c; })} />
        {#each r.if ?? [] as c, j}<span>and</span><ConditionSelect label="Only when" {moods} value={c} set={(c) => rule(i, (r) => { r.if![j] = c; })} /><button class="cut" aria-label="Remove this condition" title="Take this part out" onclick={() => rule(i, (r) => { r.if!.splice(j, 1); if (!r.if!.length) delete r.if; })}><Icon name="close" /></button>{/each}
        <span>it</span>
        {#each r.then as a, j}
          {@const put = (a: Action) => rule(i, (r) => { r.then[j] = a; })}
          {#if j}<span>and</span>{/if}
          <select class="pill" aria-label="Action" value={actionKey(a)} onchange={(e) => put(fresh(e.currentTarget.value))}>{#each choices as [k, text]}<option value={k}>{text}</option>{/each}</select>
          {#if "pop" in a}{#if a.pop !== 1}<span>by</span>{/if}<input class="pill num" type="number" step="0.1" min="-3" max="3" aria-label="How hard" title="How hard: 1 is the usual" value={a.pop} onchange={(e) => put({ pop: Math.min(3, Math.max(-3, e.currentTarget.valueAsNumber || 1)) })} />
          {:else if "feel" in a}<select class="pill" aria-label="Which feel" value={a.feel} onchange={(e) => { const f = e.currentTarget.value as typeof a.feel; put({ feel: f }); feel(f); }}>{#each FEELS as [k, text]}<option value={k}>{text}</option>{/each}</select>
            {#if !editor.doc.feel}<span class="hint">Turn on buzzes or sounds in Style, Movement</span>{/if}
          {:else if "emit" in a}<input class="pill" aria-label="Event name" title="The word your app hears" value={a.emit} onchange={(e) => put({ emit: e.currentTarget.value.trim() || "pressed" })} />
          {:else if "state" in a}<input class="pill" aria-label="State to set" title="One of its looks, below" value={a.state} onchange={(e) => put({ state: e.currentTarget.value.trim() || "active" })} />
          {:else if "impulse" in a}<input class="pill num" type="number" step="10" aria-label="Push sideways" title="Sideways" value={a.impulse[0]} onchange={(e) => put({ impulse: [e.currentTarget.valueAsNumber || 0, a.impulse[1]] })} /><input class="pill num" type="number" step="10" aria-label="Push down" title="Down, or up when it's below 0" value={a.impulse[1]} onchange={(e) => put({ impulse: [a.impulse[0], e.currentTarget.valueAsNumber || 0] })} />
          {:else if "play" in a || "stop" in a}
            {@const kind = "play" in a ? "play" : "stop"}
            <select class="pill" aria-label="Timeline to {kind}" value={"play" in a ? a.play : a.stop} onchange={(e) => put({ [kind]: e.currentTarget.value } as unknown as Action)}>{#each timelines as t (t.id)}<option value={t.id}>{t.id}</option>{/each}</select>
          {:else if "set" in a}
            <select class="pill" aria-label="What it switches" value={a.set} onchange={(e) => put(setTo(e.currentTarget.value))}>{#each [...new Set([...settable.map((i) => i.id), a.set])] as x}<option value={x}>{inputName(editor.doc, x)}</option>{/each}</select>
            {#if kindOf(a.set) === "number"}
              <select class="pill" aria-label="How it changes" value={"by" in a ? "by" : "to"} onchange={(e) => put((e.currentTarget.value === "by" ? { set: a.set, by: 1 } : { set: a.set, to: 0 }) as Action)}><option value="by">by adding</option><option value="to">to</option></select>
              <input class="pill num" type="number" aria-label="Number" value={"by" in a ? a.by : Number(a.to)} onchange={(e) => { const v = e.currentTarget.valueAsNumber || 0; put("by" in a ? { ...a, by: v } : { ...a, to: v }); }} />
            {:else if kindOf(a.set) === "boolean" && "to" in a}<select class="pill" aria-label="On or off" value={String(a.to)} onchange={(e) => { const v = e.currentTarget.value; put({ ...a, to: v === "flip" ? "flip" : v === "true" }); }}><option value="flip">on or off, in turn</option><option value="true">on</option><option value="false">off</option></select>{/if}
            <span>after</span><input class="pill num" type="number" min="0" step="0.5" aria-label="Seconds to wait" title="Seconds to wait first" value={a.after ?? 0} onchange={(e) => put({ ...a, after: e.currentTarget.valueAsNumber || undefined })} /><span>seconds</span>
          {:else}
            {@const kind = "enable" in a ? "enable" : "disable"}{@const id = "enable" in a ? a.enable : a.disable}
            <select class="pill" aria-label="Behavior" value={id} onchange={(e) => put({ [kind]: e.currentTarget.value } as unknown as Action)}>{#each [...new Set([...ids, id])] as x}<option value={x}>{KINDS.find((k) => k.type === x)?.name.toLowerCase() ?? x}{ids.includes(x) ? "" : " (not on)"}</option>{/each}</select>
          {/if}
          {#if r.then.length > 1}<button class="cut" aria-label="Remove this action" title="Take this part out" onclick={() => rule(i, (r) => { r.then.splice(j, 1); })}><Icon name="close" /></button>{/if}
        {/each}
        <div class="more"><button onclick={() => rule(i, (r) => { r.then.push({ pop: 1 }); })}><Icon name="plus" />And also</button><button onclick={() => rule(i, (r) => { r.if = [...(r.if ?? []), { hover: true }]; })}><Icon name="plus" />Only when</button><button class="bin" aria-label="Remove this sentence" title="Remove this sentence" onclick={() => edit((b) => { b.rules!.splice(i, 1); })}><Icon name="trash" /></button></div>
      </div>
    {/each}
  </Section>

  {#if b}
    <Section title="Mood">
      {#each MOODS as [key, name, about]}
        {@const v = b.moods?.[key] ?? 0}
        <label class="row trait" title={about}><span class="name">{name}</span>
          <input type="range" min="0" max="1" step="0.05" aria-label="Can get {key}" value={v} style:--fill="{v * 100}%"
            oninput={(e) => { const to = +e.currentTarget.value; edit((b) => { const { [key]: _, ...rest } = b.moods ?? {}; b.moods = to ? { ...rest, [key]: to } : rest; if (!Object.keys(b.moods).length) delete b.moods; }, `mood ${key}`); }} />
          <span class="num">{v ? `${Math.round(v * 100)}%` : "off"}</span>
        </label>
      {/each}
    </Section>
  <Section title="Character" folded id="personality">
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
  </Section>

  <Section title="What it does by itself" folded id="behaviors">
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
  </Section>


    <StatesSection {n} />
  {/if}
  {#if n.type !== "text" && n.type !== "group" && !n.look.icon && !n.element}<section class="section"><button class="btn" onclick={() => editor.addFace()}>Give it eyes</button></section>{/if}
  {/if}
{:else if editor.selected.length}
  <LayerHead />
  <Section title="All of these">
    {#each [["bounce-in", "bounce in"], ["slide-up", "slide up"], ["fade-in", "fade in"]] as [id, does]}
      <button class="pick" onclick={() => { const p = ALIVE.find((a) => a.id === id)!, tops = outermost(editor.doc, editor.selection).map((x) => x.id); editor.change((d) => tops.forEach((x, i) => enliven(d, x, p, i))); editor.say("Press Play to see it."); }}><Moves {id} /><span><b>They {does}</b>One after the other</span></button>
    {/each}
    <button class="pick" onclick={() => { const p = ALIVE.find((a) => a.id === "bouncy")!, ids = [...editor.selection]; editor.change((d) => ids.forEach((x) => enliven(d, x, p))); }}><Moves id="bouncy" /><span><b>Each is bouncy</b>Squashes when pressed</span></button>
  </Section>
{:else}
  <Section title="The whole design">
    {#each [["bounce-in", "bounces in"], ["slide-up", "slides up"], ["fade-in", "fades in"]] as [id, does]}
      <button class="pick" onclick={() => all(id)}><Moves {id} /><span><b>Everything {does}</b>One after the other</span></button>
    {/each}
    {#if moving.length}
      <p class="hint">{moving.length} {moving.length === 1 ? "layer is" : "layers are"} alive in this design.</p>
      <button class="btn" onclick={() => editor.change((d) => { for (const x of moving) still(d, x.id); })}>Keep everything still</button>
    {/if}
    <p class="hint">Or select one thing and try a life on it.</p>
  </Section>
{/if}

{#if !editor.simple}
<Section title="What the app tells it" folded={!told.length} id="inputs">
  <p class="hint">Things your app says, such as "confirmed". A sentence above can wait for them.</p>
  {#each told as i (i.id)}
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
</Section>

{/if}

<style>
  .told { display: flex; align-items: center; justify-content: space-between; gap: 0.625rem; margin-bottom: 0.375rem; font-size: 0.875rem; } .told .btn { font-family: ui-monospace, monospace; font-size: 0.75rem; flex: none; }
  .chips { display: flex; flex-wrap: wrap; gap: 0.3125rem; margin-bottom: 0.625rem; }
  .chips .btn { text-transform: none; }
  .chips .btn::first-letter { text-transform: uppercase; }
  .small { min-height: 1.8125rem; padding: 0.1875rem 0.75rem; font-size: 0.8125rem; }
  .cards { display: grid; grid-template-columns: 1fr 1fr; gap: 0.5rem; }
  .card { border: 0; display: grid; align-content: start; text-align: left; padding: 0.5rem 0.6875rem 0.625rem; border-radius: 0.9375rem; background: var(--soft); min-width: 0; line-height: 1.3; transition: background 0.15s; }
  .card:hover, .card:focus-visible { background: var(--softer); }
  .card.now { box-shadow: 0 0 0 2px var(--accent); }
  .card small { color: var(--muted); font-size: 0.7812rem; }
  .art { height: 3.125rem; display: grid; place-items: center; overflow: hidden; }
  .demo { display: grid; place-items: center; width: 4rem; }
  .card:hover .demo, .card:focus-visible .demo { animation: nod 0.7s cubic-bezier(0.2, 1.8, 0.4, 1); }
  @keyframes nod { 35% { transform: scale(1.12, 0.84); } 60% { transform: scale(0.94, 1.1); } }
  .name { width: 5rem; flex: none; }
  .num { width: 2.25rem; text-align: right; font-variant-numeric: tabular-nums; }
  .trait { margin-top: 0.375rem; }
  .kind .hint { margin: 0; }
  .indent { padding-left: 1.6875rem; }
  .wide { flex: 1; min-width: 0; }
  .gap { margin-top: 0.5rem; }
  .rule { display: flex; flex-wrap: wrap; align-items: center; gap: 0.375rem; background: var(--field); box-shadow: inset 0 0 0 1px var(--field-line); border-radius: 0.875rem; padding: 0.5625rem 0.625rem; margin-bottom: 0.5rem; color: var(--muted); }
  .rule :global(.pill) { field-sizing: content; width: auto; min-width: 1.75rem; max-width: 11.875rem; border: 0; border-radius: 0.5625rem; background-color: var(--softer) !important; color: var(--bright); font-weight: 600; padding: 0.1875rem 0.625rem; min-height: 1.75rem; }
  .rule :global(select.pill) { background-position: right 0.4375rem center !important; padding-right: 1.5625rem !important; }
  .rule :global(.pill:hover) { filter: brightness(1.12); }
  .rule .num { text-align: center; }
  .cut { border: 0; background: none; padding: 0; width: 1.25rem; height: 1.625rem; margin-left: -0.25rem; color: var(--muted); display: grid; place-items: center; border-radius: 0.4375rem; }
  .cut:hover { color: var(--danger); background: var(--soft); }
  .cut :global(svg) { width: 0.8125rem; height: 0.8125rem; }
  .more { display: flex; gap: 2px; width: 100%; margin: 2px 0 -0.1875rem -0.375rem; }
  .more button { border: 0; background: none; display: flex; align-items: center; gap: 0.25rem; padding: 0.25rem 0.4375rem; border-radius: 0.5rem; font-size: 0.7812rem; color: var(--muted); }
  .more button:hover { background: var(--soft); color: var(--bright); }
  .more :global(svg) { width: 0.875rem; height: 0.875rem; }
  .more .bin { margin-left: auto; }
  .start { margin: 0; gap: 0.3125rem; white-space: nowrap; }
  .startnum { width: 6.5rem; }
</style>
