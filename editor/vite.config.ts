import { svelte } from "@sveltejs/vite-plugin-svelte";
import { defineConfig } from "vitest/config";

export default defineConfig({
  base: "./", // served from /editor/ on the site, and from a file in the desktop app later
  plugins: [svelte()],
  server: { fs: { allow: [".."] } },
  build: { target: "es2022", outDir: "dist" },
  test: { include: ["tests/*.test.ts"] },
});
