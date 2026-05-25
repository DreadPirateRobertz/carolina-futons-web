import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import path from "path";

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./vitest.setup.ts"],
    exclude: ["e2e/**", "node_modules/**"],
    // CI standards parity (cf-s5cs) — coverage with v8 provider, thresholds
    // ratcheted to current measured floor so any regression fails CI. Raise
    // the numbers as coverage improves; never lower them.
    coverage: {
      provider: "v8",
      reporter: ["text", "lcov", "html"],
      include: ["src/**/*.{ts,tsx}"],
      exclude: [
        "src/**/*.d.ts",
        "src/**/*.test.{ts,tsx}",
        "src/**/__tests__/**",
        "src/**/__mocks__/**",
        "e2e/**",
      ],
      // cf-bhhq: emit coverage summary even when assertions fail so a
      // coverage regression is visible in CI output alongside test rot —
      // not hidden behind the non-zero exit code from the assertion failures.
      reportOnFailure: true,
      thresholds: {
        statements: 83,
        branches: 77,
        functions: 81,
        lines: 85,
      },
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
      "server-only": path.resolve(__dirname, "./src/__tests__/shims/server-only.ts"),
    },
  },
});
