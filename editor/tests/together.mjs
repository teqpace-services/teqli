// Inviting people, comments, and who changed what, with a pretend Google and two people in headless Chrome.
import assert from "node:assert/strict";
import { pretend } from "./google.mjs";

await pretend("together", async ({ now, person, shot, count, status, rect, share, shut, signIn, files, mails, sleep, until, URL_ }) => {
  const [ada, tobi] = await Promise.all(["Ada", "Tobi"].map((x) => person(x)));
  now.step = "making a project with a link";
  await ada.goto(`${URL_}/editor/`); await ada.getByRole("dialog", { name: "Start" }).waitFor();
  await ada.getByRole("button", { name: "New project" }).click(); await ada.getByRole("button", { name: "Skip" }).click();
  await rect(ada, 40, 40); await status(ada, "Saved on this device"); await ada.getByLabel("Design name").fill("Fern"); await ada.keyboard.press("Enter");
  await share(ada); await ada.getByRole("button", { name: "Get a short link" }).click(); await signIn(ada); await status(ada, "Saved$");
  const link = await until("the link", () => ada.url().match(/\/p\/([\w-]+)$/)?.[1]);

  now.step = "inviting";
  await tobi.goto(`${URL_}/p/${link}`); await tobi.getByRole("heading", { name: "This one is private" }).waitFor();
  await share(ada); await ada.getByLabel("Their email address").fill("nonsense"); await ada.getByRole("button", { name: "Invite" }).click(); await ada.getByText("doesn't look like an email").waitFor();
  await ada.getByLabel("Their email address").fill("tobi@example.com"); await ada.getByLabel("What they can do", { exact: true }).selectOption("2"); await ada.getByRole("button", { name: "Invite" }).click();
  await ada.getByLabel("What Tobi can do").waitFor(); await sleep(300); await shot(ada, "invited");
  assert.equal(mails[0].to, "tobi"); assert.ok(mails[0].words.includes(`/p/${link}`), "the email has the Teqli link"); await shut(ada);

  now.step = "the invited person chooses the file once";
  await tobi.getByRole("button", { name: "Continue with Google" }).click(); const pick = tobi.getByRole("button", { name: /I was invited/ }); await pick.waitFor(); await sleep(200); await shot(tobi, "choose");
  await tobi.evaluate(() => { window.__cancel = true; }); await pick.click(); await sleep(300); await tobi.evaluate(() => { window.__cancel = false; }); await pick.click();
  await tobi.locator(".whose b", { hasText: "Fern" }).waitFor();
  await tobi.reload(); await tobi.locator(".whose b", { hasText: "Fern" }).waitFor(); assert.equal(await tobi.getByRole("button", { name: /I was invited/ }).count(), 0, "only once");

  now.step = "looking at values without being able to change them";
  { const b = await tobi.locator(".paper").boundingBox(); await tobi.mouse.click(b.x + 60, b.y + 55); await tobi.getByRole("button", { name: /^Copy Width:/ }).waitFor(); await sleep(250); await shot(tobi, "guest-inspect"); assert.equal(await tobi.locator(".marks .handle").count(), 0, "nothing to drag"); await tobi.mouse.click(b.x + 60, b.y + 400); await tobi.getByRole("button", { name: /^Copy Width:/ }).waitFor({ state: "detached" }); }

  now.step = "a comment, an answer, and done";
  await tobi.keyboard.press("c"); const b = await tobi.locator(".paper").boundingBox(); await tobi.mouse.click(b.x + 60, b.y + 55);
  await tobi.getByLabel("Your comment").fill("Make this green"); await tobi.keyboard.press("Enter");
  await until("it is kept", () => files.get(link).comments[0]?.content === "Make this green"); assert.ok(JSON.parse(files.get(link).comments[0].anchor).teqli.node, "on the layer that is there");
  await ada.getByRole("button", { name: "Comments", exact: true }).click(); await ada.locator(".note", { hasText: "Make this green" }).click(); await ada.getByLabel("Reply").waitFor(); await sleep(250); await shot(ada, "comment");
  assert.equal(await ada.getByRole("button", { name: "Delete" }).count(), 0, "nobody deletes what somebody else said");
  await ada.getByLabel("Reply").fill("On it"); await ada.keyboard.press("Enter"); await until("answered", () => files.get(link).comments[0].replies[0]?.content === "On it");
  await tobi.getByText("On it").waitFor({ timeout: 20_000 });
  await ada.getByRole("button", { name: "Mark as done" }).click(); await until("done", () => files.get(link).comments[0].resolved); await ada.locator(".pin").waitFor({ state: "detached" });

  now.step = "letting them change it";
  await share(ada); await ada.getByLabel("What Tobi can do").selectOption("3"); await until("a writer", () => files.get(link).permissions[0].role === "writer"); await shut(ada);
  await tobi.getByText("You can change this now.").waitFor({ timeout: 30_000 }); await status(tobi, "Saved$"); await rect(tobi, 300, 200);
  await until("Ada has it", async () => (await count(ada)) === 2, 30_000);

  now.step = "who changed what";
  await ada.getByRole("button", { name: "History", exact: true }).click(); await ada.getByText(/Tobi/).first().waitFor(); await sleep(600); await shot(ada, "history");

  now.step = "taking them out";
  await share(ada); await ada.getByRole("button", { name: "Take Tobi out" }).click(); await ada.getByRole("button", { name: "Take out", exact: true }).click();
  await until("out", () => !files.get(link).permissions.length); await tobi.getByText(/stopped sharing this with you/).waitFor({ timeout: 30_000 });
});
