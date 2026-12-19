-- One row per Android waitlist address. No IPs, ad identifiers or review history.
CREATE TABLE IF NOT EXISTS android_beta (
  email TEXT PRIMARY KEY COLLATE NOCASE NOT NULL CHECK (length(email) BETWEEN 5 AND 254),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
) WITHOUT ROWID;
