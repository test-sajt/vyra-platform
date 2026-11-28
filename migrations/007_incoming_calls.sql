CREATE TABLE incoming_calls(
 room uuid PRIMARY KEY REFERENCES rooms(id) ON DELETE CASCADE,
 caller uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
 recipient uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
 video boolean NOT NULL DEFAULT false,
 expires timestamptz NOT NULL,
 CHECK(caller<>recipient)
);
CREATE INDEX incoming_calls_recipient ON incoming_calls(recipient,expires);
ALTER TABLE incoming_calls ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON incoming_calls FROM PUBLIC;
