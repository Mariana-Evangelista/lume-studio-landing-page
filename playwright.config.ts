import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/project",
  testMatch: /.*\.spec\.ts$/,
  testIgnore: [
    "**/tests/engine/integration/**",  
    "**/tests/engine/unit/**",         
  ],
  fullyParallel: true,
  forbidOnly: !!process.env.CI, 
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: [["html"], ["list"]],


  expect: {
    toHaveScreenshot: {
      maxDiffPixelRatio: 0.02,
      animations: "disabled",
    },
  },

  use: {
    baseURL: "http://localhost:4321", 
    trace: "on-first-retry",
    screenshot: "only-on-failure",
  },


  projects: [
    {
      name: "desktop",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1440, height: 1024 },
        launchOptions: {
          args: [
            "--font-render-hinting=none",
            "--disable-font-subpixel-positioning",
            "--disable-lcd-text",
          ],
        },
      },
    },
    {
      name: "tablet",
      use: {
        ...devices["iPad (gen 7)"] ,
        viewport: { width: 768, height: 1024 },
        launchOptions: {
          args: [
            "--font-render-hinting=none",
            "--disable-font-subpixel-positioning",
            "--disable-lcd-text",
          ],
        },
      },
    },
    {
      name: "mobile",
      use: {
        ...devices["Pixel 5"] ,
        viewport: { width: 375, height: 812 },
        launchOptions: {
          args: [
            "--font-render-hinting=none",
            "--disable-font-subpixel-positioning",
            "--disable-lcd-text",
          ],
        },
      },
    },
  ],
  webServer: {
    command: "npm run preview", 
    url: "http://localhost:4321",
    reuseExistingServer: !process.env.CI,
    timeout: 120 * 1000,
  },
});