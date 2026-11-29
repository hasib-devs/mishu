-- App-wide PIN gate
CREATE TABLE IF NOT EXISTS app_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

-- SHA-256 of the agreed default 4-digit PIN. No plaintext PIN in SQL.
INSERT INTO app_settings (key, value) VALUES
  ('pin_hash', '03ac674216f3e15c761ee1a5e255f067953623c8b388b4459e13f978d7c846f4'),
  ('pin_version', '1');
