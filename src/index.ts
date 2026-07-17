import { Hono } from "hono";
import { cors } from "hono/cors";
import { HTTPException } from "hono/http-exception";
import { authenticate, consumeRateLimit } from "./account";
import { deleteWord, listWords, markWordSynced, upsertWord } from "./repository";
import type { Account } from "./types";
import {
  parseCreateWordInput,
  parseSyncWordInput,
  ValidationError,
} from "./validation";

type AppEnv = {
  Bindings: Env;
  Variables: { account: Account };
};

const app = new Hono<AppEnv>();

app.use(
  "*",
  cors({
    origin: "*",
    allowMethods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allowHeaders: ["Authorization", "Content-Type"],
    exposeHeaders: [
      "X-RateLimit-Limit",
      "X-RateLimit-Remaining",
      "X-RateLimit-Reset",
      "Retry-After",
    ],
    maxAge: 86400,
  }),
);

app.get("/health", (c) => c.json({ status: "ok" }));

app.use("/api/*", async (c, next) => {
  if (!c.env.API_ACCOUNTS) {
    throw new HTTPException(500, { message: "Account config is not configured" });
  }

  const account = authenticate(c.env.API_ACCOUNTS, c.req.header("Authorization"));
  if (!account) {
    throw new HTTPException(401, { message: "Authentication is required" });
  }

  const rate = await consumeRateLimit(c.env.DB, account);
  c.header("X-RateLimit-Limit", String(rate.limit));
  c.header("X-RateLimit-Remaining", String(rate.remaining));
  c.header("X-RateLimit-Reset", rate.resetAt);
  if (rate.exceeded) {
    const retryAfter = Math.max(
      1,
      Math.ceil((Date.parse(rate.resetAt) - Date.now()) / 1000),
    );
    c.header("Retry-After", String(retryAfter));
    return c.json(
      {
        error: {
          code: "RATE_LIMITED",
          message: "Hourly request limit exceeded",
          resetAt: rate.resetAt,
        },
      },
      429,
    );
  }

  c.set("account", account);
  await next();
});

app.get("/api/v1/account", (c) => {
  const account = c.get("account");
  return c.json({ data: account });
});

app.post("/api/v1/words", async (c) => {
  const account = c.get("account");
  const input = parseCreateWordInput(await c.req.json());
  const result = await upsertWord(c.env.DB, account.username, input);
  return c.json(
    { data: result.word, created: result.created },
    result.created ? 201 : 200,
  );
});

app.get("/api/v1/words", async (c) => {
  const account = c.get("account");
  const words = await listWords(c.env.DB, account.username);
  return c.json({ data: words, total: words.length, username: account.username });
});

app.patch("/api/v1/words/:id/sync", async (c) => {
  const account = c.get("account");
  parseSyncWordInput(await c.req.json());
  const word = await markWordSynced(c.env.DB, c.req.param("id"), account.username);
  if (!word) {
    throw new HTTPException(404, { message: "Word collection was not found" });
  }
  return c.json({ data: word });
});

app.delete("/api/v1/words/:id", async (c) => {
  const account = c.get("account");
  const deleted = await deleteWord(c.env.DB, c.req.param("id"), account.username);
  if (!deleted) {
    throw new HTTPException(404, { message: "Word collection was not found" });
  }
  return c.body(null, 204);
});

app.notFound((c) =>
  c.json({ error: { code: "NOT_FOUND", message: "Route was not found" } }, 404),
);

app.onError((error, c) => {
  if (error instanceof ValidationError) {
    return c.json(
      { error: { code: "VALIDATION_ERROR", message: error.message } },
      400,
    );
  }

  if (error instanceof SyntaxError) {
    return c.json(
      { error: { code: "INVALID_JSON", message: "Request body must be valid JSON" } },
      400,
    );
  }

  if (error instanceof HTTPException) {
    const code =
      error.status === 401
        ? "UNAUTHORIZED"
        : error.status === 404
          ? "NOT_FOUND"
          : "HTTP_ERROR";
    const message =
      error.message ||
      (error.status === 401
        ? "Authentication is required"
        : error.status === 404
          ? "Resource was not found"
          : "Request failed");
    return c.json({ error: { code, message } }, error.status);
  }

  console.error(error);
  return c.json(
    { error: { code: "INTERNAL_ERROR", message: "Internal server error" } },
    500,
  );
});

export default app;
