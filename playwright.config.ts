import { defineConfig } from "@playwright/test";
import { existsSync } from "node:fs";
const baseURL = "http://127.0.0.1:4173/ChartHub/";
export default defineConfig({
  testDir: "tests",
  use: {
    baseURL,
    launchOptions: {
      executablePath: existsSync("/usr/bin/chromium")
        ? "/usr/bin/chromium"
        : undefined,
    },
  },
  webServer: {
    command:
      "npm run preview -- --base /ChartHub/ --host 127.0.0.1 --strictPort",
    url: baseURL,
  },
});
