import { defineConfig } from "vite";
export default defineConfig({
  base: process.env.VITE_BASE ?? "./",
  define: { global: "globalThis" },
  build: { target: "es2022", chunkSizeWarningLimit: 4000 },
});
