import { defineConfig } from "vitest/config";
import { pageTemplate } from "./src/build/page-plugin";

export default defineConfig({
  plugins: [pageTemplate()],
  test: {
    include: ["tests/unit/**/*.test.ts"],
    environment: "node",
  },
});
