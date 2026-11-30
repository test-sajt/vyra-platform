-- Keep numbers permanently reserved even after account deletion, without retaining the deleted ID.
CREATE TABLE pioneer_program (singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton), started_at timestamptz);
INSERT INTO pioneer_program(singleton) VALUES(true);
CREATE TABLE pioneer_members (
 number integer PRIMARY KEY CHECK(number BETWEEN 1 AND 1000),
 uid uuid UNIQUE REFERENCES profiles(id) ON DELETE SET NULL,
 awarded_at timestamptz NOT NULL DEFAULT now(),
 visible boolean NOT NULL DEFAULT true
);
CREATE TABLE pioneer_exclusions (uid uuid PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE);
ALTER TABLE pioneer_program ENABLE ROW LEVEL SECURITY;
ALTER TABLE pioneer_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE pioneer_exclusions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON pioneer_program,pioneer_members,pioneer_exclusions FROM PUBLIC;
