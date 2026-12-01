const { defineConfig, devices } = require('@playwright/test');

module.exports = defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  timeout: 15000,
  workers: 1,
  reporter: [
    [process.env.CI ? 'line' : 'html', { open: 'never' }],
    ['./reporters/llm-failure-reporter.js', {
      enableAnalysis: process.env.DISABLE_LLM_ANALYSIS !== 'true',
      outputDir: process.env.LLM_ANALYSIS_OUTPUT_DIR || 'test-results/llm-analysis',
    }],
  ],
  use: {
    baseURL: 'http://localhost:3000',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: {
    command: 'npm start',
    url: 'http://localhost:3000',
    reuseExistingServer: !process.env.CI,
  },
});