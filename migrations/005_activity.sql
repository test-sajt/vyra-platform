CREATE FUNCTION vyra_notice_event() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 PERFORM pg_notify('vyra_activity',NEW.recipient::text);
 RETURN NEW;
END $$;
CREATE TRIGGER on_notice AFTER INSERT ON notices FOR EACH ROW EXECUTE FUNCTION vyra_notice_event();
CREATE INDEX IF NOT EXISTS follows_reverse ON follows(target,actor);
