import { defineConfig } from "@playwright/test";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
const scriptTestEnv = {
  NODE_OPTIONS: `${process.env.NODE_OPTIONS ?? ""} --import ${pathToFileURL(resolve("tests/support/fetch-mock.mjs")).href}`,
  APPS_SCRIPT_URL: "https://script.google.com/macros/s/local-test/exec",
  APPS_SCRIPT_SECRET: "local-apps-script-secret",
};
export default defineConfig({
  testDir: "./tests",
  testMatch: "*.spec.ts",
  workers: 1,
  timeout: 90000,
  expect: { timeout: 20000 },
  outputDir: "artifacts/browser",
  reporter: "list",
  use: {
    channel: "msedge",
    headless: true,
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
  },
  webServer: [
    {
      command: "node tests/support/supabase.mjs",
      url: "http://127.0.0.1:54329/health",
      timeout: 30000,
    },
    {
      command: "corepack pnpm --dir karyawan dev --port 3200",
      url: "http://localhost:3200",
      timeout: 120000,
      env: {
        ...scriptTestEnv,
        NEXT_BUILD_DIR: ".next-test",
        NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54329",
        SUPABASE_SECRET_KEY: "local-service-secret",
      },
    },
    {
      command: "corepack pnpm --dir editor dev --port 3201",
      url: "http://localhost:3201/login",
      timeout: 120000,
      env: {
        ...scriptTestEnv,
        SUPABASE_SECRET_KEY: "local-service-secret",
        NEXT_BUILD_DIR: ".next-test",
        NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54329",
        NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "local-publishable-key",
      },
    },
  ],
});
