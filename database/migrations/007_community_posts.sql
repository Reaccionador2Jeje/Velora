-- Velora Community: authenticated text updates.
CREATE TABLE IF NOT EXISTS community_posts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  author_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body VARCHAR(1200) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT community_posts_body_not_empty CHECK (char_length(btrim(body)) > 0)
);

CREATE INDEX IF NOT EXISTS community_posts_created_at_idx
  ON community_posts(created_at DESC);

CREATE INDEX IF NOT EXISTS community_posts_author_id_idx
  ON community_posts(author_id, created_at DESC);
