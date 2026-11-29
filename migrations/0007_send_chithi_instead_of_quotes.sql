-- The links pipeline now sends the hourly Bangla chithi instead of a quote.
ALTER TABLE f4t_chithi_targets RENAME COLUMN last_quote TO last_chithi;

DROP INDEX IF EXISTS idx_f4t_chithi_quote_history_sent;
DROP TABLE IF EXISTS f4t_chithi_quote_history;
