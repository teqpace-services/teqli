// Runs in the hidden window of a smoke build: does the editor work in this web view?
addEventListener("load", async () => {
  const wait = async (what, f) => { for (let i = 0; i < 100; i++) { const v = f(); if (v) return v; await new Promise((r) => setTimeout(r, 100)); } throw new Error("waited for " + what); };
  const button = (name) => [...document.querySelectorAll("button")].find((b) => b.textContent.trim() === name);
  const invoke = window.__TAURI__.core.invoke;
  try {
    await wait("the first design", () => document.querySelectorAll("[data-id]").length > 3);
    button("Play").click();
    const player = await wait("the player", () => document.querySelector("teqli-player")?.scene && document.querySelector("teqli-player"));
    player.scene.advance(60);
    const n = player.scene.node(0);
    if (!Number.isFinite(n.x)) throw new Error("the engine gave no position");
    button("Back to editing").click();
    await wait("the canvas", () => document.querySelector(".stage"));
    (await wait("the Insert tab", () => button("Insert"))).click();
    await wait("the icons", () => document.querySelectorAll(".icons button").length > 100);
    const blocked = await fetch("https://example.com/").then(() => "reached the internet", () => "");
    if (blocked) throw new Error(blocked);
    const refused = await invoke("open_link", { url: "https://example.com/" }).then(() => false, () => true);
    if (!refused) throw new Error("opened a link it shouldn't");
    invoke("smoke_result", { text: "ok, " + navigator.userAgent });
  } catch (e) {
    invoke("smoke_result", { text: "failed: " + e.message + " | " + (document.querySelector(".message")?.textContent ?? "") });
  }
});
