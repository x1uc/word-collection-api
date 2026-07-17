import type { CreateWordInput, SyncWordInput } from "./types";

export class ValidationError extends Error {}

function requireString(
  value: unknown,
  field: string,
  maxLength: number,
): string {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new ValidationError(`${field} must be a non-empty string`);
  }

  const trimmed = value.trim();
  if (trimmed.length > maxLength) {
    throw new ValidationError(`${field} must be at most ${maxLength} characters`);
  }
  return trimmed;
}

function requireObject(value: unknown): Record<string, unknown> {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    throw new ValidationError("request body must be a JSON object");
  }
  return value as Record<string, unknown>;
}

export function parseCreateWordInput(value: unknown): CreateWordInput {
  const body = requireObject(value);
  if (typeof body.syncedToYoudao !== "boolean") {
    throw new ValidationError("syncedToYoudao must be a boolean");
  }

  return {
    deviceName: requireString(body.deviceName, "deviceName", 100),
    originalWord: requireString(body.originalWord, "originalWord", 256),
    meaning: requireString(body.meaning, "meaning", 20_000),
    syncedToYoudao: body.syncedToYoudao,
  };
}

export function parseSyncWordInput(value: unknown): SyncWordInput {
  const body = requireObject(value);
  if (body.syncedToYoudao !== true) {
    throw new ValidationError("syncedToYoudao must be true");
  }

  return {
    syncedToYoudao: true,
  };
}

export function normalizeWord(word: string): string {
  return word.normalize("NFKC").toLocaleLowerCase("en-US");
}
