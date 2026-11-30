UPDATE profiles SET private=true WHERE teen AND NOT private;
ALTER TABLE profiles ADD CONSTRAINT teen_profiles_private CHECK (NOT teen OR private);
CREATE OR REPLACE FUNCTION visible(a uuid,p posts) RETURNS boolean LANGUAGE sql STABLE AS $$
SELECT permitted(a,p.author) AND (p.author=a OR (NOT p.archived AND p.published<=now()
AND (NOT p.sensitive OR EXISTS(SELECT FROM profiles self WHERE self.id=a AND NOT self.teen AND self.settings->>'sensitive'='show'))
AND (p.audience<>'close' OR EXISTS(SELECT FROM boundaries WHERE actor=p.author AND target=a AND kind='close'))
AND (p.kind<>'story' OR p.published>now()-interval '24 hours' OR EXISTS(SELECT FROM reactions WHERE post=p.id AND actor=p.author AND kind='highlight')))) $$;
