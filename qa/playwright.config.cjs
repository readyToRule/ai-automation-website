const { defineConfig } = require("@playwright/test");
module.exports = defineConfig({
  testDir: ".",
  testMatch: "regression.spec.cjs",
  timeout: 45000,
  workers: 1,
  retries: 0,
  reporter: [["list"], ["html", { open: "never", outputFolder: "../playwright-report" }]],
  use: { browserName: "chromium", headless: true, screenshot: "only-on-failure", trace: "retain-on-failure" },
  outputDir: "../test-results"
});
