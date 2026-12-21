// Builds src/lib/vcs.ts into one file for the command line: `pnpm build:vcs` writes ../cli/vcs.js.
import { svelte } from "@sveltejs/vite-plugin-svelte";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [svelte(), {
    // Comparing never draws an icon or runs the engine: the icon set and the engine stay out.
    name: "no-icons", enforce: "pre",
    resolveId: (id) => (/vendor\/teqons\/|(^|\/)teqli\.js$/.test(id) ? `\0none:${id}` : null),
    load: (id) => (id.startsWith("\0none:") ? "export const ICONS = {}; export default {}; export const render = () => null; export const loadTeqli = () => { throw new Error('no engine here'); };" : null),
  }],
  build: {
    target: "node20", outDir: "../cli", emptyOutDir: false, copyPublicDir: false, minify: true,
    lib: { entry: "src/lib/vcs.ts", formats: ["es"], fileName: () => "vcs.js" },
    rollupOptions: { output: { codeSplitting: false } },
  },
});
