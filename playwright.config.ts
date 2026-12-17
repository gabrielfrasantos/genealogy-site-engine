import { defineConfig } from "@playwright/test";

const PORT = Number(process.env.E2E_PORT ?? 8788);

export default defineConfig({
  testDir: "tests",
  timeout: 120_000,
  expect: { timeout: 15_000 },
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: { trace: "off", locale: "pt-BR", timezoneId: "America/Sao_Paulo" },
  webServer: process.env.PARITY_URL
    ? undefined
    : {
        command: "npm run e2e:server",
        url: `http://localhost:${PORT}/`,
        reuseExistingServer: !process.env.CI,
        timeout: 120_000,
        stdout: "ignore",
        stderr: "pipe",
      },
  projects: [
    {
      // Real data. Snapshots live outside git, in baseline-live/.
      name: "parity",
      testMatch: "parity/**/*.spec.ts",
      snapshotPathTemplate: "baseline-live/{arg}{ext}",
    },
    {
      // Fictional fixture family, served by the local Worker.
      name: "e2e",
      testMatch: "e2e/**/*.spec.ts",
      use: { baseURL: `http://localhost:${PORT}/` },
      // Committed snapshots are rendered in the CI container (mcr.microsoft.com/playwright, see ci.yml);
      // other machines render fonts slightly differently, so locally they compare against a
      // git-ignored baseline taken before the change (npm run test:visual:baseline).
      snapshotPathTemplate: process.env.VISUAL_SNAPSHOTS === "committed" ? "tests/e2e/__screenshots__/{arg}{ext}" : ".visual-local/{arg}{ext}",
    },
  ],
});
