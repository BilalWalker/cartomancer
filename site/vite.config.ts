import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

export default defineConfig({
  base: "./",
  resolve: {
    alias: {
      "@kit": fileURLToPath(new URL("../kit/engine/src", import.meta.url)),
      "@maker": fileURLToPath(new URL("../kit/maker/src", import.meta.url)),
    },
  },
  server: {
    port: 5177,
    strictPort: true,
  },
});
