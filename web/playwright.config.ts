import { defineConfig } from "@playwright/test";
import { tmpdir } from "node:os";
import { join } from "node:path";
const baseURL = "http://localhost:8195";
export default defineConfig({
  testDir: "./tests",
  timeout: 45000,
  workers: 1,
  reporter: "list",
  use: {
    baseURL,
    channel: process.platform === "win32" ? "chrome" : undefined,
    viewport: { width: 1440, height: 900 },
    trace: "retain-on-failure",
  },
  webServer: {
    cwd: "..",
    command:
      (process.platform === "win32" ? ".venv\\Scripts\\python.exe" : "python") +
      " -m uvicorn backend.main:app --host 127.0.0.1 --port 8195 --no-access-log",
    env: {
      PUBLIC_ORIGIN: baseURL,
      APP_ENV: "test",
      DATA_DIR: join(tmpdir(), "examsentinel-qa-" + Date.now()),
      SMTP_HOST: "",
      DATABASE_URL: "",
    },
    url: baseURL + "/api/v1/health",
  },
});
