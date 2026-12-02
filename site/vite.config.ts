import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import { shellPlugin } from "./scripts/shell-plugin.js";

export default defineConfig({
  base: "./",
  plugins: [shellPlugin()],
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
