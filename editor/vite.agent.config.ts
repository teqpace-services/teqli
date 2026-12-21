// Builds src/lib/agent.ts into one file for the Teqli connector for Claude: `pnpm build:agent` writes ../mcp/kit.js.
import { svelte } from "@sveltejs/vite-plugin-svelte";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [svelte(), {
    // The connector loads the engine itself, from bindings/web.
    name: "no-engine", enforce: "pre",
    resolveId: (id) => (/(^|\/)teqli\.js$/.test(id) ? `\0none:${id}` : null),
    load: (id) => (id.startsWith("\0none:") ? "export const loadTeqli = () => { throw new Error('no engine here'); }; export default {};" : null),
  }],
  build: {
    target: "node20", outDir: "../mcp", emptyOutDir: false, copyPublicDir: false, minify: true,
    lib: { entry: "src/lib/agent.ts", formats: ["es"], fileName: () => "kit.js" },
    rollupOptions: { output: { codeSplitting: false } },
  },
});
