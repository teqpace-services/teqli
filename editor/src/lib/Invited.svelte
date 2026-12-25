<script lang="ts">
  import Face from "./Face.svelte";
  import Icon from "./Icon.svelte";
  import { online } from "./online.svelte";
  import { type Person, ROLES, why } from "./server";

  /** Who was let in by name, and letting others in. Google Drive keeps the list and sends the emails. */
  let people = $state.raw<Person[] | null>(null), email = $state(""), role = $state(3), busy = $state(false), wrong = $state(""), told = $state(""), sure = $state("");
  const fetch = (again = true) => online.folk(again).then((p) => (people = p));
  fetch();
  const run = async (job: () => Promise<unknown>) => { if (busy) return; busy = true; wrong = told = ""; try { await job(); await fetch(); } catch (e) { wrong = why(e); } finally { busy = false; } };
  const invite = () => run(async () => {
    const to = email.trim();
    if (!/^\S+@\S+\.\S+$/.test(to)) throw new Error("That doesn't look like an email address.");
    if (people?.some((p) => p.email?.toLowerCase() === to.toLowerCase())) throw new Error("They are in already. Change what they can do in the list.");
    await online.invite(to, role);
    email = ""; told = `Google sent ${to} an email with the link.`;
  });
  const others = $derived((people ?? []).filter((p) => p.role < 4));
</script>

<section aria-label="People you invite">
  <h3>Invite people</h3>
  <form novalidate onsubmit={(e) => { e.preventDefault(); invite(); }}>
    <label class="field"><input type="email" aria-label="Their email address" placeholder="Their Google email" autocomplete="off" bind:value={email} /></label>
    <label class="field pick"><select aria-label="What they can do" bind:value={role}>{#each [1, 2, 3] as r}<option value={r}>{ROLES[r]}</option>{/each}</select></label>
    <button class="btn" disabled={busy || !email.trim()}>Invite</button>
  </form>
  {#if wrong}<p class="wrong" role="alert">{wrong}</p>{:else if told}<p class="told" role="status">{told}</p>{/if}
  {#each others as p (p.id)}
    <div class="one"><Face name={p.name ?? ""} who={p.id ?? ""} size={32} /><span><b>{p.name}</b>{#if p.email !== p.name}<small>{p.email}</small>{/if}</span>
      {#if sure === p.id}<button class="btn stop" disabled={busy} onclick={() => run(() => online.allowed(p.id!, 0)).then(() => (sure = ""))}>Take out</button><button class="btn" onclick={() => (sure = "")}>Keep</button>
      {:else}<label class="field pick"><select aria-label="What {p.name} can do" value={p.role} disabled={busy} onchange={(e) => { const r = +e.currentTarget.value; run(() => online.allowed(p.id!, r)); }}>{#each [1, 2, 3] as r}<option value={r}>{ROLES[r]}</option>{/each}</select></label>
        <button class="btn icon" aria-label="Take {p.name} out" title="Take out" onclick={() => (sure = p.id!)}><Icon name="close" /></button>{/if}</div>
  {/each}
</section>

<style>
  section { margin-top: 1rem; } h3 { font-size: 0.9375rem; margin: 0 0 0.5rem; }
  form { display: grid; grid-template-columns: 1fr auto auto; gap: 0.5rem; } form .field { min-width: 0; } .field.pick { flex: none; width: auto; margin: 0; } .pick select { width: auto; } form { align-items: stretch; } form .btn { border-radius: 999px; height: auto; aspect-ratio: auto; padding-inline: 1rem; } form input { width: 100%; min-width: 0; }
  .one { display: flex; align-items: center; gap: 0.625rem; padding: 0.5rem 0; } .one span { flex: 1; min-width: 0; display: grid; line-height: 1.3; } .one b, small { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } small { color: var(--muted); }
  .wrong { color: var(--danger); font-weight: 600; margin: 0.5rem 0 0; } .told { color: var(--muted); margin: 0.5rem 0 0; } .stop { color: var(--danger); }
  @media (max-width: 560px) { form { grid-template-columns: 1fr 1fr; } form .field:first-child { grid-column: 1 / -1; } .btn, select { min-height: 2.75rem; } }
</style>
