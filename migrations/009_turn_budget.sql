-- Owner-only server-side accounting; no client credentials stored except revocable username.
CREATE TABLE IF NOT EXISTS turn_budget_state (
  id integer PRIMARY KEY CHECK (id=1), period text NOT NULL DEFAULT '',
  high_bytes bigint NOT NULL DEFAULT 0, measured_bytes bigint,
  checked_at timestamptz, status text NOT NULL DEFAULT 'unconfigured',
  warned boolean NOT NULL DEFAULT false, stopped boolean NOT NULL DEFAULT false
);
INSERT INTO turn_budget_state(id) VALUES(1) ON CONFLICT DO NOTHING;
CREATE TABLE IF NOT EXISTS turn_budget_credentials (
  key_id text NOT NULL, username text NOT NULL, expires_at timestamptz NOT NULL,
  PRIMARY KEY(key_id,username)
);
ALTER TABLE turn_budget_state ENABLE ROW LEVEL SECURITY;
ALTER TABLE turn_budget_credentials ENABLE ROW LEVEL SECURITY;
