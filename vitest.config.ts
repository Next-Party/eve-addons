import { resolve } from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@shared": resolve(import.meta.dirname, "shared") } },
  test: {
    // Os testes das bibliotecas usam localStorage e BroadcastChannel como no navegador.
    environment: "jsdom",
    include: ["shared/**/*.test.{ts,tsx}", "addons/**/*.test.{ts,tsx}", "scripts/**/*.test.ts", "server/**/*.test.ts"],
  },
});
