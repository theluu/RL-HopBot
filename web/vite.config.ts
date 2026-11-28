import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

const api = process.env.API_PORT ?? "8766";

export default defineConfig({
  base: "./",
  plugins: [react()],
  server: {
    port: 5174,
    strictPort: true,
    proxy: {
      "/api": `http://localhost:${api}`,
      "/ws": { target: `ws://localhost:${api}`, ws: true },
    },
  },
  test: { environment: "jsdom" },
});
