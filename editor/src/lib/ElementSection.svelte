<script lang="ts">
  import { editor } from "./editor.svelte";
  import { kindOf } from "./elements";
  import { pickFiles } from "./files";
  import Icon from "./Icon.svelte";
  import { readImage } from "./media";
  import { LOOK_NAMES, type LookId, type TeqNode, uid } from "./model";
  import PropFields from "./PropFields.svelte";
  import Section from "./Section.svelte";
  import { styler } from "./styler.svelte";

  /** One element from the library: what it says and does, and whose look it has. */
  const { n }: { n: TeqNode } = $props();
  const kind = $derived(kindOf(n.element!.kind)), now = $derived({ ...kind?.start, ...n.element!.props });
  const LOOKS = LOOK_NAMES;
  const project = $derived(editor.doc.style?.look ?? "soft"), name = (id: string) => LOOKS.find(([l]) => l === id)![1];
  async function picture() {
    const id = n.id;
    try {
      const [f] = await pickFiles("image/png,image/jpeg,image/webp,image/gif");
      if (!f) return;
      const asset = await readImage(f, f.name), key = uid("img");
      editor.doc.assets = { ...editor.doc.assets, [key]: asset };
      editor.setElement(id, { picture: key });
    } catch (e) { editor.say(e instanceof Error ? e.message : String(e)); }
  }
</script>

{#if kind}
  <Section title={kind.name} id="element">
    {#snippet actions()}<button class="tiny" aria-label="See its states" title="See every state it has, in the library" onclick={() => (editor.library = { page: kind.group === "Elements" ? kind.id : kind.group === "Answers" ? "moves" : "loaders" })}><Icon name="eye" /></button>{/snippet}
    <PropFields props={kind.props} {now} set={(p) => editor.setElement(n.id, p)} {picture} screens={editor.pages.flatMap((p) => p.screens).filter((id) => id !== editor.at).map((id) => [id, editor.nameOf(id)])} />
  </Section>
  <Section title="Look of this one" id="element-look">
    {#if n.element!.look}
      <label class="field"><select aria-label="Look of this one" value={n.element!.look} onchange={(e) => editor.elementLook(n.id, e.currentTarget.value as LookId)}>{#each LOOKS as [id, title]}<option value={id}>{title}</option>{/each}</select></label>
      <button class="btn" onclick={() => editor.elementLook(n.id)}>Follow the project again</button>
    {:else}<p class="hint">Follows the project: <b>{name(project)}</b></p><button class="btn" onclick={() => editor.elementLook(n.id, project)}>Give it its own look</button>{/if}
  </Section>
  <Section title="Whole project" id="element-all" folded>
    <p class="hint">Change the look, and {editor.elements.count === 1 ? "this element follows" : `${editor.elements.count} elements on ${editor.elements.screens === 1 ? "this screen" : `${editor.elements.screens} screens`} follow`}.</p>
    <label class="field"><select aria-label="Look of every element" value={project} onchange={(e) => styler.whole({ look: e.currentTarget.value as LookId })}>{#each LOOKS as [id, title]}<option value={id}>{title}</option>{/each}</select></label>
  </Section>
{/if}

<style>
  .btn { margin-top: 0.5rem; } .hint { margin: 0 0 0.25rem; } b { color: var(--bright); }
</style>
