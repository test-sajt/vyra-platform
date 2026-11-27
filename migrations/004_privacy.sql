ALTER TABLE posts ADD COLUMN highlight_title text NOT NULL DEFAULT '';
ALTER TABLE posts ADD COLUMN highlight_cover uuid REFERENCES media ON DELETE SET NULL;
ALTER TABLE posts ADD COLUMN sensitive boolean NOT NULL DEFAULT false;
ALTER TABLE messages ADD COLUMN gif_url text NOT NULL DEFAULT '';
CREATE TABLE webhook_receipts(id text PRIMARY KEY,created timestamptz DEFAULT now());
ALTER TABLE webhook_receipts ENABLE ROW LEVEL SECURITY;
CREATE TABLE features(key text PRIMARY KEY,enabled boolean NOT NULL DEFAULT true);
ALTER TABLE features ENABLE ROW LEVEL SECURITY;
INSERT INTO features VALUES('posts',true),('reels',true),('stories',true),('messages',true);