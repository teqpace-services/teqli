// Google sign-in, saving to Google Drive, short links and two people's changes, with a pretend Google and several
// people in headless Chrome. Nothing here reaches Google. Run with `node tests/drive.mjs`. SHOTS=<folder> keeps pictures.
import assert from "node:assert/strict";
import { pretend } from "./google.mjs";

await pretend("drive", async ({ now, person, shot, doc, count, inDrive, status, rect, fileMenu, share, shut, signIn, google, files, calls, sleep, until, URL_, holdBefore }) => {
  now.step = "working without signing in";
  const [ada, tobi, passer] = await Promise.all(["Ada", "Tobi", "Passer"].map((x) => person(x)));
  await ada.goto(`${URL_}/editor/`); await ada.getByRole("dialog", { name: "Start" }).waitFor(); await shot(ada, "home");
  await ada.getByRole("button", { name: "New project" }).click();
  await ada.getByRole("button", { name: "Skip" }).click();
  await rect(ada, 40, 40); await status(ada, "Saved on this device");
  assert.equal(calls.length, 0, "nothing goes to Google before signing in");
  assert.equal(await ada.evaluate(() => typeof window.google), "undefined", "not even Google's script");
  await ada.getByLabel("Design name").fill("Fern"); await ada.keyboard.press("Enter");

  now.step = "signing in from Share";
  await share(ada); await sleep(400); await shot(ada, "share-out"); await ada.getByRole("button", { name: "Get a short link" }).click();
  await ada.getByRole("heading", { name: "Keep your designs in Google Drive" }).waitFor(); await sleep(300); await shot(ada, "signin");
  await ada.evaluate(() => { window.__block = true; }); await signIn(ada); await ada.getByText(/stopped Google's window/).waitFor();
  await ada.evaluate(() => { window.__block = false; window.__tick = false; }); await signIn(ada); await ada.getByText(/box ticked/).waitFor();
  await ada.evaluate(() => { window.__tick = true; }); await signIn(ada);
  await status(ada, "Saved$");
  const link = await until("the address is the link", () => ada.url().match(/\/p\/([\w-]+)$/)?.[1]);
  assert.equal(files.get(link).name, "Fern.teq.json"); assert.equal(inDrive(link).nodes.length, 1);
  assert.deepEqual(files.get(link).permissions, [], "private to begin with");
  assert.equal([...files.values()].find((f) => f.id === files.get(link).parents[0]).name, "Teqli");

  now.step = "a stranger can't open it, and then can";
  await passer.goto(`${URL_}/p/${link}`); await passer.getByRole("heading", { name: "This one is private" }).waitFor(); await shot(passer, "private");
  await share(ada); assert.ok(await ada.getByRole("radio", { name: /Only people you invite/ }).isChecked()); await sleep(400); await shot(ada, "share");
  await ada.getByRole("radio", { name: /Anyone with the link/ }).check({ force: true });
  await until("it is open", () => files.get(link).permissions.length === 1); await until("it says so", () => ada.getByRole("radio", { name: /Anyone with the link/ }).isChecked());
  await ada.getByRole("button", { name: "Copy link" }).click(); await until("it's copied", async () => (await ada.evaluate(() => navigator.clipboard.readText())) === `${URL_}/p/${link}`);
  await shut(ada);
  await passer.goto(`${URL_}/p/${link}`); await passer.locator(".whose b", { hasText: "Fern" }).waitFor(); await sleep(300); await shot(passer, "look");
  await passer.getByRole("button", { name: "Make a copy" }).waitFor(); assert.doesNotMatch(await passer.locator(".whose").innerText(), /ada/, "not the owner's address");
  const fits = await passer.locator(".visiting").evaluate((e) => e.scrollWidth <= e.clientWidth); assert.ok(fits, "the label is inside its box");
  assert.ok(passer.url().endsWith(`/p/${link}`)); assert.equal(await passer.evaluate(() => typeof window.google === "undefined" || !localStorage.getItem("teqli.google")), true);

  now.step = "opening changes nothing";
  const saves = files.get(link).revisions.length;
  await ada.reload(); await status(ada, "Saved$"); assert.ok(ada.url().endsWith(`/p/${link}`)); await sleep(2500);
  assert.equal(files.get(link).revisions.length, saves, "a reload saves nothing"); assert.equal(await ada.evaluate(() => window.__asked), undefined, "and needs no window");

  now.step = "two people at the same moment";
  files.get(link).permissions.push({ id: "id-tobi", type: "user", role: "writer", who: "tobi" }); google.choose(link, "tobi");
  await tobi.goto(`${URL_}/editor/`); await tobi.getByRole("button", { name: "Use Google Drive" }).click(); await signIn(tobi);
  await tobi.getByRole("heading", { name: "Keep your designs" }).waitFor({ state: "detached" });
  await tobi.goto(`${URL_}/p/${link}`); await until("Tobi has the shape", async () => (await count(tobi)) === 1); await status(tobi, "Saved$");
  await Promise.all([rect(ada, 200, 60), rect(tobi, 320, 200)]);
  await until("both have all three", async () => (await count(ada)) === 3 && (await count(tobi)) === 3, 30_000);
  assert.equal(inDrive(link).nodes.length, 3);
  await until("the stranger's page follows", async () => (await passer.locator(".stage [data-id]").evaluateAll((e) => new Set(e.map((x) => x.dataset.id)).size)) === 3, 30_000);

  now.step = "a save that lands between looking and saving";
  holdBefore((f) => { const d = JSON.parse(google.text(f.id)); const c = structuredClone(d.nodes[0]); c.look.y += 500; d.nodes.push({ ...c, id: "sneaked", name: "Sneaked" }); f.appProperties.trail += " other1"; google.put(f, JSON.stringify(d)); });
  await rect(ada, 60, 260);
  await until("nothing is lost, anywhere", async () => inDrive(link).nodes.length === 5 && (await count(ada)) === 5 && (await count(tobi)) === 5, 30_000);
  assert.ok(inDrive(link).nodes.some((x) => x.id === "sneaked"));

  now.step = "undo leaves the other's work";
  await ada.keyboard.press("Meta+z"); await until("only Ada's last is gone", async () => inDrive(link).nodes.length === 4 && (await count(tobi)) === 4 && inDrive(link).nodes.some((x) => x.id === "sneaked"), 30_000);
  await status(ada, "Saved$"); const quietly = files.get(link).revisions.length; await sleep(8000); assert.equal(files.get(link).revisions.length, quietly, "they don't keep answering each other");

  now.step = "Google's hour ends";
  google.end(); await rect(ada, 200, 260); await status(ada, "Reconnect Drive"); await sleep(200); await shot(ada, "connect");
  assert.equal(inDrive(link).nodes.length, 4);
  await ada.reload(); await status(ada, "Reconnect Drive"); assert.equal(await count(ada), 5, "it is safe on this device");
  await ada.getByRole("button", { name: "Reconnect Drive" }).click(); await until("it goes on", () => inDrive(link).nodes.length === 5); await status(ada, "Saved$");
  await tobi.getByRole("button", { name: "Reconnect Drive" }).click(); await until("Tobi too", async () => (await count(tobi)) === 5);
  // Near its end, a press that is made anyway asks for the next hour.
  await ada.evaluate(() => { const k = JSON.parse(localStorage.getItem("teqli.google")); localStorage.setItem("teqli.google", JSON.stringify({ ...k, until: Date.now() + 60_000 })); });
  const asked = await ada.evaluate(() => window.__asked); await ada.getByRole("button", { name: "Undo", exact: true }).hover(); await share(ada);
  await until("asked again", async () => (await ada.evaluate(() => window.__asked)) > asked && (await ada.evaluate(() => JSON.parse(localStorage.getItem("teqli.google")).until - Date.now())) > 3_000_000); await shut(ada);

  now.step = "offline, and busy";
  ada.away = true; await rect(ada, 320, 40); await status(ada, "Offline"); await rect(tobi, 100, 330); await until("Tobi's is there", () => inDrive(link).nodes.length === 6);
  ada.away = false; await until("both, once back", async () => inDrive(link).nodes.length === 7 && (await count(ada)) === 7, 60_000);
  tobi.busy = true; await rect(tobi, 180, 330); await sleep(1500); tobi.busy = false; await until("a busy Drive is tried again", () => inDrive(link).nodes.length === 8, 60_000); await until("Ada has it", async () => (await count(ada)) === 8);

  now.step = "the same thing changed twice while apart";
  const first = (await doc(ada)).nodes[0].id, xOf = async (p) => (await doc(p)).nodes.find((o) => o.id === first)?.look.x;
  for (const p of [ada, tobi]) if (await p.getByRole("radio", { name: "Pro" }).count()) await p.getByRole("radio", { name: "Pro" }).click();
  const setX = async (p, v) => { await p.locator(`.stage [data-id="${first}"]`).first().click({ force: true }); const f = p.getByLabel("Centre X", { exact: true }); await f.fill(String(v)); await f.press("Enter"); await p.keyboard.press("Escape"); };
  tobi.away = true; await setX(tobi, 20); await status(tobi, "Offline"); const gone = Date.now();
  await setX(ada, 120); await until("Ada's is saved", () => inDrive(link).nodes.find((o) => o.id === first).look.x === 120);
  await sleep(Math.max(0, 21_000 - (Date.now() - gone))); tobi.away = false;
  await tobi.getByRole("heading", { name: "You both changed the same thing" }).waitFor({ timeout: 70_000 }); await sleep(300); await shot(tobi, "clash");
  await tobi.getByRole("radio", { name: "Theirs" }).check({ force: true }); await tobi.getByRole("button", { name: "Use this one" }).click();
  await until("the same for both", async () => (await xOf(ada)) === 120 && (await xOf(tobi)) === 120 && inDrive(link).nodes.find((o) => o.id === first).look.x === 120, 30_000);

  now.step = "taking it back";
  await share(ada); await ada.getByRole("radio", { name: /Only people you invite/ }).check({ force: true });
  await passer.getByRole("heading", { name: /private|Private/ }).waitFor({ timeout: 30_000 }); await until("off", () => !files.get(link).permissions.some((p) => p.type === "anyone")); await shut(ada);
  files.get(link).permissions = []; await tobi.getByText(/stopped sharing this with you/).waitFor({ timeout: 30_000 }); assert.doesNotMatch(tobi.url(), /\/p\//); assert.equal(await count(tobi), 8, "what he had stays");

  now.step = "another device";
  const phone = await person("Ada phone", { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await phone.goto(`${URL_}/p/${link}`); await phone.getByRole("heading", { name: "This one is private" }).waitFor(); await signIn(phone);
  await until("her project, from its link", async () => (await count(phone)) === 8); await sleep(500); await shot(phone, "phone"); assert.ok(phone.url().endsWith(`/p/${link}`));

  now.step = "the bin";
  await share(ada); await ada.getByRole("radio", { name: /Anyone with the link/ }).check({ force: true }); await until("open again", () => files.get(link).permissions.length === 1); await until("done", () => ada.getByRole("radio", { name: /Anyone with the link/ }).isEnabled()); await shut(ada);
  await fileMenu(ada, "Your projects"); await sleep(400); await shot(ada, "projects");
  await ada.getByRole("button", { name: "More for Fern" }).click(); await ada.getByRole("menuitem", { name: "Put in the bin" }).click(); await sleep(200); await shot(ada, "bin");
  await ada.getByRole("button", { name: "Put in the bin" }).click(); await ada.getByText("Fern is in the bin.").waitFor(); await until("in Drive's bin too", () => files.get(link).trashed);
  assert.deepEqual(files.get(link).permissions, [], "nobody can get it from Google either"); await sleep(1500);
  await ada.getByRole("button", { name: /^Bin/ }).click(); assert.equal(await ada.getByRole("button", { name: "Put back", exact: true }).and(ada.locator(".card *")).count(), 1, "it is there once");
  await ada.locator(".card").getByRole("button", { name: "Put back" }).click(); await until("back, and open as before", () => !files.get(link).trashed && files.get(link).permissions.length === 1);

  now.step = "signing out";
  await fileMenu(tobi, "Google Drive…"); await sleep(400); await shot(tobi, "account"); await tobi.getByRole("button", { name: "Sign out" }).click(); await tobi.getByRole("dialog", { name: "Google Drive" }).waitFor({ state: "detached" });
  assert.equal(await tobi.evaluate(() => localStorage.getItem("teqli.google") ?? localStorage.getItem("teqli.me")), null);
});
