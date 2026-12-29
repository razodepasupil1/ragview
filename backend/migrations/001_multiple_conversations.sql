ALTER TABLE conversations DROP CONSTRAINT IF EXISTS conversations_owner_id_document_id_key;
CREATE INDEX IF NOT EXISTS conversations_owner_document_updated_idx
  ON conversations (owner_id, document_id, updated_at DESC);
