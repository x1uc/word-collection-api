import {
  cloudflareTest,
  readD1Migrations,
} from "@cloudflare/vitest-pool-workers";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [
    cloudflareTest({
      wrangler: { configPath: "./wrangler.jsonc" },
      miniflare: {
        bindings: {
          API_ACCOUNTS: JSON.stringify({
            "alice-secret-key": { username: "alice", hourlyLimit: 100 },
            "bob-secret-key-123": { username: "bob", hourlyLimit: 2 },
          }),
          TEST_MIGRATIONS: await readD1Migrations("./migrations"),
        },
      },
    }),
  ],
  test: {
    include: ["test/**/*.test.ts"],
  },
});
