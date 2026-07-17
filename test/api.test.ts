import { applyD1Migrations, env, SELF } from "cloudflare:test";
import { beforeEach, describe, expect, it } from "vitest";
import type { WordCollection } from "../src/types";

type WordResponse = { data: WordCollection; created?: boolean };
type ListResponse = { data: WordCollection[]; total: number; username: string };
type ErrorResponse = { error: { code: string; message: string } };

function headers(key = "alice-secret-key") {
  return { Authorization: `Bearer ${key}`, "Content-Type": "application/json" };
}

async function createWord(
  overrides: Record<string, unknown> = {},
  key = "alice-secret-key",
) {
  return SELF.fetch("https://example.com/api/v1/words", {
    method: "POST",
    headers: headers(key),
    body: JSON.stringify({
      deviceName: "laptop",
      originalWord: "Hello",
      meaning: "你好",
      syncedToYoudao: false,
      ...overrides,
    }),
  });
}

beforeEach(async () => {
  await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
  await env.DB.prepare("DELETE FROM word_collections").run();
  await env.DB.prepare("DELETE FROM account_rate_limits").run();
});

describe("word collection API", () => {
  it("exposes health and CORS without authentication", async () => {
    const health = await SELF.fetch("https://example.com/health");
    expect(await health.json()).toEqual({ status: "ok" });

    const preflight = await SELF.fetch("https://example.com/api/v1/words", {
      method: "OPTIONS",
      headers: {
        Origin: "chrome-extension://test",
        "Access-Control-Request-Method": "DELETE",
        "Access-Control-Request-Headers": "authorization,content-type",
      },
    });
    expect(preflight.status).toBe(204);
    expect(preflight.headers.get("access-control-allow-origin")).toBe("*");
  });

  it("derives the account from the Bearer key", async () => {
    const missing = await SELF.fetch("https://example.com/api/v1/account");
    expect(missing.status).toBe(401);

    const account = await SELF.fetch("https://example.com/api/v1/account", {
      headers: headers(),
    });
    expect(await account.json()).toEqual({
      data: { username: "alice", hourlyLimit: 100 },
    });
    expect(account.headers.get("x-ratelimit-remaining")).toBe("99");
  });

  it("creates, merges, lists, syncs, and deletes a word", async () => {
    const first = await createWord({ originalWord: "  Hello  " });
    expect(first.status).toBe(201);
    const firstBody = (await first.json()) as WordResponse;

    const merged = await createWord({
      deviceName: "phone",
      originalWord: "HELLO",
      meaning: "你好；喂",
      syncedToYoudao: true,
    });
    const mergedBody = (await merged.json()) as WordResponse;
    expect(merged.status).toBe(200);
    expect(mergedBody.data.id).toBe(firstBody.data.id);
    expect(mergedBody.data.deviceName).toBe("phone");

    const list = await SELF.fetch("https://example.com/api/v1/words", {
      headers: headers(),
    });
    const listBody = (await list.json()) as ListResponse;
    expect(listBody).toMatchObject({ total: 1, username: "alice" });

    const synced = await SELF.fetch(
      `https://example.com/api/v1/words/${firstBody.data.id}/sync`,
      {
        method: "PATCH",
        headers: headers(),
        body: JSON.stringify({ syncedToYoudao: true }),
      },
    );
    expect(((await synced.json()) as WordResponse).data.deviceName).toBe("phone");

    const deleted = await SELF.fetch(
      `https://example.com/api/v1/words/${firstBody.data.id}`,
      { method: "DELETE", headers: headers() },
    );
    expect(deleted.status).toBe(204);
    expect((await env.DB.prepare("SELECT COUNT(*) count FROM word_collections").first<{ count: number }>())?.count).toBe(0);
  });

  it("isolates accounts even when the word is identical", async () => {
    expect((await createWord()).status).toBe(201);
    expect((await createWord({}, "bob-secret-key-123")).status).toBe(201);
    const row = await env.DB.prepare(
      "SELECT COUNT(*) AS count FROM word_collections",
    ).first<{ count: number }>();
    expect(row?.count).toBe(2);
  });

  it("enforces each account hourly limit", async () => {
    for (let index = 0; index < 2; index++) {
      const response = await SELF.fetch("https://example.com/api/v1/account", {
        headers: headers("bob-secret-key-123"),
      });
      expect(response.status).toBe(200);
    }
    const limited = await SELF.fetch("https://example.com/api/v1/account", {
      headers: headers("bob-secret-key-123"),
    });
    expect(limited.status).toBe(429);
    expect(((await limited.json()) as ErrorResponse).error.code).toBe("RATE_LIMITED");
    expect(limited.headers.get("retry-after")).toBeTruthy();
  });

  it("validates input and ownership", async () => {
    expect((await createWord({ deviceName: "" })).status).toBe(400);
    const response = await SELF.fetch(
      "https://example.com/api/v1/words/missing",
      { method: "DELETE", headers: headers() },
    );
    expect(response.status).toBe(404);
  });
});
