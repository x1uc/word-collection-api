import type { Account } from "./types";

type RateLimit = {
  limit: number;
  remaining: number;
  resetAt: string;
  exceeded: boolean;
};

let cachedRaw = "";
let cachedAccounts = new Map<string, Account>();

function parseAccounts(raw: string): Map<string, Account> {
  if (raw === cachedRaw) return cachedAccounts;

  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    throw new Error("API_ACCOUNTS must be valid JSON");
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("API_ACCOUNTS must be a JSON object");
  }

  const accounts = new Map<string, Account>();
  for (const [key, config] of Object.entries(value)) {
    if (
      key.length < 16 ||
      !config ||
      typeof config !== "object" ||
      Array.isArray(config)
    ) {
      throw new Error("API_ACCOUNTS contains an invalid entry");
    }
    const { username, hourlyLimit } = config as Record<string, unknown>;
    if (
      typeof username !== "string" ||
      !username.trim() ||
      username.length > 100 ||
      !Number.isInteger(hourlyLimit) ||
      (hourlyLimit as number) < 1 ||
      (hourlyLimit as number) > 10_000
    ) {
      throw new Error("API_ACCOUNTS contains an invalid account config");
    }
    accounts.set(key, {
      username: username.trim(),
      hourlyLimit: hourlyLimit as number,
    });
  }

  cachedRaw = raw;
  cachedAccounts = accounts;
  return accounts;
}

export function authenticate(rawConfig: string, authorization?: string): Account | null {
  if (!authorization?.startsWith("Bearer ")) return null;
  const key = authorization.slice("Bearer ".length);
  return parseAccounts(rawConfig).get(key) ?? null;
}

export async function consumeRateLimit(
  db: D1Database,
  account: Account,
  now = Date.now(),
): Promise<RateLimit> {
  const windowStart = Math.floor(now / 3_600_000) * 3_600_000;
  const row = await db
    .prepare(
      `INSERT INTO account_rate_limits (username, window_start, request_count)
       VALUES (?, ?, 1)
       ON CONFLICT(username, window_start) DO UPDATE SET
         request_count = account_rate_limits.request_count + 1
       RETURNING request_count`,
    )
    .bind(account.username, windowStart)
    .first<{ request_count: number }>();

  if (!row) throw new Error("D1 did not return the rate limit counter");
  return {
    limit: account.hourlyLimit,
    remaining: Math.max(0, account.hourlyLimit - row.request_count),
    resetAt: new Date(windowStart + 3_600_000).toISOString(),
    exceeded: row.request_count > account.hourlyLimit,
  };
}
