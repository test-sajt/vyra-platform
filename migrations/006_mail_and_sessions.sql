ALTER TABLE sessions ADD COLUMN assurance smallint NOT NULL DEFAULT 1;
CREATE TABLE contact_emails(uid uuid PRIMARY KEY REFERENCES profiles ON DELETE CASCADE,email text NOT NULL);
ALTER TABLE contact_emails ENABLE ROW LEVEL SECURITY;
ALTER TABLE delivery ADD COLUMN notice bigint UNIQUE REFERENCES notices ON DELETE CASCADE;
CREATE INDEX email_status ON delivery(status,next_try);
