import type {
  CreateWordInput,
  WordCollection,
  WordCollectionRow,
} from "./types";
import { normalizeWord } from "./validation";

function toWordCollection(row: WordCollectionRow): WordCollection {
  return {
    id: row.id,
    username: row.username,
    deviceName: row.last_device_name,
    originalWord: row.original_word,
    meaning: row.meaning,
    syncedToYoudao: row.synced_to_youdao === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function upsertWord(
  db: D1Database,
  username: string,
  input: CreateWordInput,
): Promise<{ word: WordCollection; created: boolean }> {
  const candidateId = crypto.randomUUID();
  const now = new Date().toISOString();
  const row = await db
    .prepare(
      `INSERT INTO word_collections (
        id, username, last_device_name, original_word, normalized_word,
        meaning, synced_to_youdao, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(username, normalized_word) DO UPDATE SET
        last_device_name = excluded.last_device_name,
        original_word = excluded.original_word,
        meaning = excluded.meaning,
        synced_to_youdao = CASE
          WHEN word_collections.synced_to_youdao = 1 OR excluded.synced_to_youdao = 1 THEN 1
          ELSE 0
        END,
        updated_at = excluded.updated_at
      RETURNING *`,
    )
    .bind(
      candidateId,
      username,
      input.deviceName,
      input.originalWord,
      normalizeWord(input.originalWord),
      input.meaning,
      input.syncedToYoudao ? 1 : 0,
      now,
      now,
    )
    .first<WordCollectionRow>();

  if (!row) throw new Error("D1 did not return the saved word");
  return { word: toWordCollection(row), created: row.id === candidateId };
}

export async function listWords(
  db: D1Database,
  username: string,
): Promise<WordCollection[]> {
  const result = await db
    .prepare(
      `SELECT * FROM word_collections
       WHERE username = ?
       ORDER BY updated_at DESC, id DESC`,
    )
    .bind(username)
    .all<WordCollectionRow>();

  return result.results.map(toWordCollection);
}

export async function markWordSynced(
  db: D1Database,
  id: string,
  username: string,
): Promise<WordCollection | null> {
  const row = await db
    .prepare(
      `UPDATE word_collections
       SET synced_to_youdao = 1, updated_at = ?
       WHERE id = ? AND username = ?
       RETURNING *`,
    )
    .bind(new Date().toISOString(), id, username)
    .first<WordCollectionRow>();

  return row ? toWordCollection(row) : null;
}

export async function deleteWord(
  db: D1Database,
  id: string,
  username: string,
): Promise<boolean> {
  const result = await db
    .prepare("DELETE FROM word_collections WHERE id = ? AND username = ?")
    .bind(id, username)
    .run();
  return (result.meta.changes ?? 0) > 0;
}
