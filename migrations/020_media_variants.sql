ALTER TABLE media ADD COLUMN IF NOT EXISTS width integer, ADD COLUMN IF NOT EXISTS height integer, ADD COLUMN IF NOT EXISTS blur text, ADD COLUMN IF NOT EXISTS color text;
CREATE TABLE IF NOT EXISTS media_variants(media uuid REFERENCES media ON DELETE CASCADE,w integer CHECK(w>0),mime text NOT NULL,bytes integer NOT NULL,payload bytea NOT NULL,PRIMARY KEY(media,w));
