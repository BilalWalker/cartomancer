import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@kit": fileURLToPath(new URL("../kit/engine/src", import.meta.url)),
      "@maker": fileURLToPath(new URL("../kit/maker/src", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
  },
});
