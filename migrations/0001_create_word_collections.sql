CREATE TABLE word_collections (
  id TEXT PRIMARY KEY NOT NULL,
  username TEXT NOT NULL,
  last_device_name TEXT NOT NULL,
  original_word TEXT NOT NULL,
  normalized_word TEXT NOT NULL,
  meaning TEXT NOT NULL,
  synced_to_youdao INTEGER NOT NULL DEFAULT 0 CHECK (synced_to_youdao IN (0, 1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (username, normalized_word)
);

CREATE INDEX idx_word_collections_username_updated_at
  ON word_collections (username, updated_at DESC);

