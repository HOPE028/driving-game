-- Public names use SQLite's ASCII NOCASE collation. Preserve the original spelling.
-- Passwords use scrypt (N = 16384, r = 8, p = 5), 16 random salt bytes, 32 output bytes.
CREATE TABLE players (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL COLLATE NOCASE UNIQUE
    CHECK (length(name) BETWEEN 3 AND 20 AND name NOT GLOB '*[^A-Za-z0-9_-]*'),
  avatar INTEGER NOT NULL DEFAULT 0 CHECK (avatar BETWEEN 0 AND 7),
  salt TEXT NOT NULL,
  password_hash TEXT NOT NULL
);

CREATE TABLE sessions (
  hash TEXT PRIMARY KEY NOT NULL,
  player INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  expires INTEGER NOT NULL
);
CREATE INDEX sessions_expiry ON sessions(expires);
CREATE INDEX sessions_player ON sessions(player);

CREATE TABLE rate_limits (
  bucket TEXT PRIMARY KEY NOT NULL,
  attempts INTEGER NOT NULL,
  expires INTEGER NOT NULL
);
CREATE INDEX rate_limits_expiry ON rate_limits(expires);
