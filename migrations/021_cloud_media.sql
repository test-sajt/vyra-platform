-- Existing external objects belong to the original Supabase backend.
ALTER TABLE media_storage_objects ADD COLUMN provider text NOT NULL DEFAULT 'supabase' CHECK(provider IN ('supabase','r2','b2'));
CREATE INDEX media_storage_provider_idx ON media_storage_objects(provider);
-- Conservative persistent quota ledger: failed/uncertain writes remain charged.
CREATE TABLE media_cloud_quota (
 provider text NOT NULL CHECK(provider IN ('r2','b2')),
 period text NOT NULL,
 bytes bigint NOT NULL DEFAULT 0 CHECK(bytes>=0),
 ops bigint NOT NULL DEFAULT 0 CHECK(ops>=0),
 PRIMARY KEY(provider,period)
);
ALTER TABLE media_cloud_quota ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON media_cloud_quota FROM PUBLIC;
