import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  base: "./",
  plugins: [react()],
  build: { outDir: "dist", emptyOutDir: true, chunkSizeWarningLimit: 900 },
  test: { environment: "jsdom", include: ["tests/**/*.test.{ts,tsx}", "test/scratch/**/*.test.{ts,tsx}"] },
} as never);
