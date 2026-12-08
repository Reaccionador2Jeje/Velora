-- Velora 0.5.0: Firebase Authentication identity bridge.
-- Existing Velora accounts and password/OAuth identities remain intact.
CREATE TABLE IF NOT EXISTS firebase_identities (
  firebase_uid TEXT PRIMARY KEY,
  user_id UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  provider VARCHAR(16) NOT NULL CHECK (provider IN ('github', 'google')),
  provider_email TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS firebase_identities_user_id_idx ON firebase_identities(user_id);
