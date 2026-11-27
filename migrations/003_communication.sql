ALTER TABLE members ADD COLUMN pending boolean NOT NULL DEFAULT false;
ALTER TABLE rooms ADD COLUMN avatar uuid REFERENCES media ON DELETE SET NULL;
ALTER TABLE members ADD COLUMN joined timestamptz NOT NULL DEFAULT now();
-- Preserve access to conversations created in earlier releases.
UPDATE members SET joined=rooms.created FROM rooms WHERE rooms.id=members.room;
CREATE INDEX message_sender ON messages(sender);
CREATE TABLE account_warnings(id bigserial PRIMARY KEY,target uuid REFERENCES profiles ON DELETE CASCADE,actor uuid REFERENCES profiles ON DELETE SET NULL,reason text NOT NULL,created timestamptz DEFAULT now());
ALTER TABLE account_warnings ENABLE ROW LEVEL SECURITY;