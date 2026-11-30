import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

export default defineConfig({
  base: "./",
  resolve: {
    alias: {
      "@kit": fileURLToPath(new URL("../../kit/engine/src", import.meta.url)),
    },
  },
  build: {
    // Every asset is written as a file, so the floor plan picture is never
    // hidden inside a data: URL.
    assetsInlineLimit: 0,
  },
  server: {
    port: 5175,
    strictPort: true,
  },
});
