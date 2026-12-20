// What the site's pages share. The player is only fetched when a page has something alive on it.
const live = [...document.querySelectorAll("teqli-player")];
if (live.length) {
  const home = new URL(".", import.meta.url);
  import(new URL("bindings/web/player.js", home).href).catch(() => {});
  // Designs further down wait until they are nearly in view.
  const soon = new IntersectionObserver((all) => {
    for (const { isIntersecting, target } of all) {
      if (!isIntersecting) continue;
      soon.unobserve(target);
      target.setAttribute("src", target.dataset.src);
    }
  }, { rootMargin: "600px" });
  for (const p of live) if (p.dataset.src) soon.observe(p);
}

// Tabs: a press or an arrow key shows one panel and hides the rest.
for (const box of document.querySelectorAll("[data-tabs]")) {
  const tabs = [...box.querySelectorAll('[role="tab"]')];
  const show = (tab) => {
    for (const t of tabs) {
      const on = t === tab;
      t.setAttribute("aria-selected", on);
      t.tabIndex = on ? 0 : -1;
      document.getElementById(t.getAttribute("aria-controls")).hidden = !on;
    }
  };
  for (const t of tabs) {
    t.addEventListener("click", () => show(t));
    t.addEventListener("keydown", (e) => {
      const by = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
      const to = e.key === "Home" ? tabs[0] : e.key === "End" ? tabs.at(-1) : by && tabs[(tabs.indexOf(t) + by + tabs.length) % tabs.length];
      if (!to) return;
      e.preventDefault();
      show(to);
      to.focus();
    });
  }
}

// What an app would tell a design, by hand: a switch or a button beside it.
const beside = (el) => el.closest("section, article").querySelector("teqli-player");
document.addEventListener("input", (e) => {
  const id = e.target.dataset?.input;
  if (id) beside(e.target).setInput(id, e.target.checked);
});
document.addEventListener("click", (e) => {
  const id = e.target.dataset?.trigger, menu = document.querySelector(".menu[open]");
  if (id) beside(e.target).setInput(id, true);
  if (menu && !e.target.closest(".menu summary")) menu.open = false;
});
document.addEventListener("keydown", (e) => {
  const menu = document.querySelector(".menu[open]");
  if (e.key === "Escape" && menu) { menu.open = false; menu.querySelector("summary").focus(); }
});
