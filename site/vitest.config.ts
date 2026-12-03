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
    // The time limit of a test is there to stop a test that hangs. The
    // heaviest tests take over a second alone and several times that when
    // every suite of the repository runs at once, so the limit leaves room
    // for a busy machine. It is not a check of speed.
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
});
