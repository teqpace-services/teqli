// The whole editor as one page, for a chat with Claude: `pnpm build:chat` writes ../mcp/editor.html. A page in a chat may
// load nothing from outside, so everything is in it but the PDF and video maker, which the connector hands over when asked.
import { svelte } from "@sveltejs/vite-plugin-svelte";
import { defineConfig, type Plugin } from "vite";

const onePage: Plugin = {
  name: "one-page", enforce: "post",
  generateBundle(_, all) {
    const page = Object.values(all).find((f) => f.fileName.endsWith(".html"));
    if (page?.type !== "asset") throw new Error("no page");
    let html = String(page.source).replace(/<link rel="icon"[^>]*>/, ""); // a page in a chat has no tab
    // Some chats give a page no storage, where even asking for it fails. The design is in its file anyway.
    html = html.replace("<head>", () => `<head><script>try { localStorage } catch { const kept = new Map(); Object.defineProperty(window, "localStorage", { value: { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => void kept.set(k, String(v)), removeItem: (k) => void kept.delete(k) } }); }</script>`);
    // Vite writes what to load ahead (nothing: it is all here) only after this, so that is done here too.
    for (const [name, f] of Object.entries(all)) {
      if (f === page) continue;
      const file = name.split("/").at(-1)!, tag = (kind: string) => new RegExp(`<${kind}[^>]*${file.replace(/[.\\]/g, "\\$&")}"[^>]*>(</script>)?`);
      if (f.type === "chunk") { html = html.replace(tag("script"), ""); html = html.replace("</body>", () => `<script type="module">${f.code.replace(/__VITE_PRELOAD__\w*/g, "void 0").replace(/<\/(script)/gi, "<\\/$1")}</script></body>`); }
      else if (name.endsWith(".css")) html = html.replace(tag("link"), () => `<style>${f.source}</style>`);
      else if (Object.values(all).some((o) => o !== f && String(o.type === "chunk" ? o.code : o.source).includes(file)) && !page.source.toString().includes(`rel="icon" href="./${name}"`)) throw new Error(`${name} would be left out of the page`);
      delete all[name];
    }
    page.source = html;
    page.fileName = "editor.html";
  },
};

export default defineConfig({
  mode: "chat", base: "./",
  plugins: [{ name: "handed-over", enforce: "pre", resolveId: (id) => (/render\.wasm\?url$/.test(id) ? "\0render" : null), load: (id) => (id === "\0render" ? 'export default "ui://teqli/render.wasm";' : null) }, svelte(), onePage],
  build: { target: "es2022", outDir: "../mcp", emptyOutDir: false, copyPublicDir: false, assetsInlineLimit: () => true, cssCodeSplit: false, modulePreload: false, chunkSizeWarningLimit: 10_000, rollupOptions: { output: { codeSplitting: false } } },
});
