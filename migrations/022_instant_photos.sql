-- Messages keep a placeholder only. No permanent media ID or image URL is created.
ALTER TABLE messages ADD COLUMN instant_limit smallint
  CHECK (instant_limit IS NULL OR (instant_limit IN (1,3) AND media IS NULL AND body='' AND coalesce(gif_url,'')=''));
ALTER TABLE media_storage_objects ADD COLUMN instant boolean NOT NULL DEFAULT false;
ALTER TABLE media_storage_objects ADD COLUMN cleanup_after timestamptz;
CREATE INDEX instant_garbage ON media_storage_objects(cleanup_after,created) WHERE instant AND state<>'live';

CREATE TABLE instant_photos (
  message bigint PRIMARY KEY REFERENCES messages ON DELETE CASCADE,
  recipient uuid NOT NULL REFERENCES profiles ON DELETE CASCADE,
  remaining smallint NOT NULL CHECK(remaining BETWEEN 1 AND 3),
  expires timestamptz NOT NULL,
  mime text NOT NULL CHECK(mime IN ('image/jpeg','image/png','image/webp')),
  bytes integer NOT NULL CHECK(bytes BETWEEN 52 AND 2097180),
  secret bytea NOT NULL CHECK(octet_length(secret)=32),
  payload bytea,
  storage_key uuid UNIQUE REFERENCES media_storage_objects,
  CHECK ((payload IS NULL) <> (storage_key IS NULL)),
  CHECK (payload IS NULL OR octet_length(payload)=bytes)
);
CREATE INDEX instant_expiry ON instant_photos(expires);
CREATE INDEX instant_recipient ON instant_photos(recipient);
CREATE TRIGGER instant_queue_object_delete AFTER DELETE ON instant_photos
  FOR EACH ROW EXECUTE FUNCTION queue_deleted_media_object();
ALTER TABLE instant_photos ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON instant_photos FROM PUBLIC;
