export type WordCollectionRow = {
  id: string;
  username: string;
  last_device_name: string;
  original_word: string;
  normalized_word: string;
  meaning: string;
  synced_to_youdao: number;
  created_at: string;
  updated_at: string;
};

export type WordCollection = {
  id: string;
  username: string;
  deviceName: string;
  originalWord: string;
  meaning: string;
  syncedToYoudao: boolean;
  createdAt: string;
  updatedAt: string;
};

export type CreateWordInput = {
  deviceName: string;
  originalWord: string;
  meaning: string;
  syncedToYoudao: boolean;
};

export type SyncWordInput = {
  syncedToYoudao: true;
};

export type Account = {
  username: string;
  hourlyLimit: number;
};
