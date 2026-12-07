import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // Nest uses node:test under nest/ (npm run test:nest); keep Vitest on src/
    exclude: ["**/node_modules/**", "**/dist/**", "nest/**"],
  },
});
