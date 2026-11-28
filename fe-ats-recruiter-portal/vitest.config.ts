import { defineConfig } from "vitest/config";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));
const alias = { "@": path.join(root, "src") };
const setupFiles = [path.join(root, "src/test/setup.ts")];

export default defineConfig({
  resolve: { alias },
  test: {
    projects: [
      {
        resolve: { alias },
        test: {
          name: "unit",
          environment: "node",
          include: ["src/**/*.test.ts"],
          setupFiles,
        },
      },
      {
        resolve: { alias },
        test: {
          name: "rtl",
          environment: "jsdom",
          include: ["src/**/*.test.tsx"],
          setupFiles,
        },
      },
    ],
  },
});
