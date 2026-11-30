ALTER TABLE reports ADD COLUMN category text NOT NULL DEFAULT 'other' CHECK(category IN ('other','account','technical','privacy','harassment','spam','safety','copyright'));
ALTER TABLE reports ADD COLUMN resolution text NOT NULL DEFAULT '';
ALTER TABLE reports ADD COLUMN reviewed_at timestamptz;
ALTER TABLE reports ADD COLUMN reviewed_by uuid REFERENCES profiles ON DELETE SET NULL;
CREATE INDEX reports_actor_history ON reports(actor,id DESC);
CREATE INDEX reports_status_queue ON reports(status,id DESC);
REVOKE ALL ON reports FROM PUBLIC;
