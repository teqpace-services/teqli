<script lang="ts">
  import Section from "./Section.svelte";
  import ColorField from "./ColorField.svelte";
  import { editor } from "./editor.svelte";
  import Icon from "./Icon.svelte";
  import { type Token, uid } from "./model";
  import NumberField from "./NumberField.svelte";

  const tokens = $derived(editor.doc.tokens ?? []);
  const uses = (id: string) => editor.all().reduce((sum, p) => sum + (p.nodes ?? []).filter((n) => Object.values(n.tokens ?? {}).includes(id)).length + (Object.values(p.board.tokens ?? {}).includes(id) ? 1 : 0), 0);
  const edit = (id: string, patch: Partial<Token>) => editor.change((d) => { const t = d.tokens!.find((x) => x.id === id)!; for (const [k, v] of Object.entries(patch)) v === undefined ? delete (t as any)[k] : ((t as any)[k] = v); }, `token ${id} ${Object.keys(patch)}`);
  const add = (type: Token["type"]) => editor.change((d) => {
    const n = (d.tokens ?? []).filter((t) => t.type === type).length + 1;
    d.tokens ??= []; // on its own line: the value of ??= isn't the live array
    d.tokens.push({ id: uid("t"), type, name: type === "color" ? `Colour ${n}` : `Number ${n}`, value: type === "color" ? "#BC2229" : 16 });
  });
  const remove = (id: string) => editor.change((d) => { d.tokens = d.tokens!.filter((t) => t.id !== id); });
</script>

<Section title="Shared values">
  {#each tokens as t (t.id)}
    <div class="token">
      <div class="row">
        <label class="field wide"><input aria-label="Name of {t.name}" value={t.name} onchange={(e) => { const name = e.currentTarget.value.trim(); if (name) edit(t.id, { name }); else e.currentTarget.value = t.name; }} /></label>
        <span class="hint">{uses(t.id)} uses</span>
        <button class="btn icon" aria-label="Remove {t.name}" title="Remove. What follows it keeps its colour." onclick={() => remove(t.id)}><Icon name="trash" /></button>
      </div>
      {#if t.type === "color"}
        <ColorField label="Light" value={String(t.value)} set={(value) => edit(t.id, { value: value! })} />
        <ColorField label="Dark" optional start={String(t.value)} value={t.dark as string | undefined} set={(dark) => edit(t.id, { dark })} />
      {:else}<div class="gap"><NumberField label="Value" name="Value of {t.name}" value={+t.value} set={(value) => edit(t.id, { value })} /></div>{/if}
    </div>
  {/each}
  <div class="row"><button class="btn" onclick={() => add("color")}>Add a colour</button><button class="btn" onclick={() => add("number")}>Add a number</button></div>
  {#if tokens.some((t) => t.dark !== undefined)}<label class="row"><input type="checkbox" bind:checked={editor.dark} /> Show the dark colours</label>{/if}
  <p class="hint">Change one and everything that follows it changes. Players use the dark colours when the phone or page is dark.</p>
</Section>

<style>
  .token { padding-bottom: 12px; margin-bottom: 12px; border-bottom: 1px solid var(--line); }
  .wide { flex: 1; }
  .gap { margin-top: 8px; }
  .row .hint { white-space: nowrap; margin: 0; }
</style>
