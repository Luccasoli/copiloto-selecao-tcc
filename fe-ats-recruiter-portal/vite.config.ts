import { defineConfig } from "vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  server: {
    host: true,
    port: 5173,
    // Compose only publishes 5173 — never hop to 5174/5175
    strictPort: true,
    allowedHosts: true,
    proxy: {
      "/api": {
        target: "http://backend:3000",
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api/, ""),
      },
      "/selection-copilot": {
        target: "http://selection-copilot:3002",
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/selection-copilot/, ""),
      },
    },
  },
  resolve: {
    tsconfigPaths: true,
    dedupe: ["react", "react-dom", "@tanstack/react-router", "@tanstack/react-query"],
  },
  plugins: [
    tailwindcss(),
    tanstackStart({
      // Keep SSR error wrapper in src/server.ts
      server: { entry: "server" },
    }),
    viteReact(),
  ],
});
