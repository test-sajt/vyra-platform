-- Additive migration: existing media remain readable and unchanged.
CREATE TABLE media_storage_objects (
 id uuid PRIMARY KEY,
 owner uuid REFERENCES profiles(id) ON DELETE SET NULL,
 bytes integer NOT NULL CHECK(bytes>0 AND bytes<=25165824),
 state text NOT NULL CHECK(state IN ('pending','live','garbage')),
 purpose text NOT NULL CHECK(purpose IN ('upload','migration')),
 created timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE media_storage_objects ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON media_storage_objects FROM PUBLIC;
CREATE TABLE media_storage_guard (id integer PRIMARY KEY CHECK(id=1), revision bigint NOT NULL DEFAULT 0);
INSERT INTO media_storage_guard(id) VALUES(1);
ALTER TABLE media_storage_guard ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON media_storage_guard FROM PUBLIC;
ALTER TABLE media ADD COLUMN storage_key uuid UNIQUE REFERENCES media_storage_objects(id);
ALTER TABLE media ALTER COLUMN payload DROP NOT NULL;
ALTER TABLE media ADD CONSTRAINT media_has_content CHECK(payload IS NOT NULL OR storage_key IS NOT NULL);
CREATE FUNCTION queue_deleted_media_object() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF OLD.storage_key IS NOT NULL THEN
  UPDATE media_storage_objects SET state='garbage',owner=NULL WHERE id=OLD.storage_key;
 END IF;
 RETURN OLD;
END $$;
CREATE TRIGGER media_queue_object_delete AFTER DELETE ON media FOR EACH ROW EXECUTE FUNCTION queue_deleted_media_object();
REVOKE ALL ON FUNCTION queue_deleted_media_object() FROM PUBLIC;
