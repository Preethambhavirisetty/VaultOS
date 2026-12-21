import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "e2e",
  use: {
    baseURL: "http://localhost:5189",
    channel: process.env.CHROME_CHANNEL,
  },
  webServer: {
    command: "npm run build && npx vite preview --port 5189 --strictPort",
    url: "http://localhost:5189",
  },
});
