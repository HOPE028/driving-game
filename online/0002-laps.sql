-- A start belongs to one session. Logging out discards unfinished laps.
CREATE TABLE attempts (
  id TEXT PRIMARY KEY,
  session TEXT NOT NULL REFERENCES sessions(hash) ON DELETE CASCADE,
  board TEXT NOT NULL,
  started INTEGER NOT NULL
);
CREATE INDEX attempts_started ON attempts(started);
CREATE INDEX attempts_session ON attempts(session);

-- Retain aggregates only. A dirty personal best never replaces a clean time.
CREATE TABLE records (
  player INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  board TEXT NOT NULL,
  track TEXT NOT NULL,
  car TEXT NOT NULL,
  laps INTEGER NOT NULL,
  clean INTEGER NOT NULL,
  personal INTEGER NOT NULL CHECK (personal > 0),
  ranked INTEGER CHECK (ranked >= personal),
  PRIMARY KEY (player, board)
);
CREATE INDEX world_times ON records(board, ranked, player) WHERE ranked IS NOT NULL;
