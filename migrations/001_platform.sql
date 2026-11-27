CREATE TABLE profiles (
 id uuid PRIMARY KEY, username varchar(30) UNIQUE NOT NULL, name varchar(80) NOT NULL,
 bio text NOT NULL DEFAULT '', link text NOT NULL DEFAULT '', avatar uuid, private boolean NOT NULL DEFAULT true,
 teen boolean NOT NULL, kind text NOT NULL DEFAULT 'personal', active boolean NOT NULL DEFAULT true,
 suspended boolean NOT NULL DEFAULT false, settings jsonb NOT NULL DEFAULT '{}', joined timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE credentials (id uuid PRIMARY KEY REFERENCES profiles ON DELETE CASCADE, email text UNIQUE NOT NULL, hash text NOT NULL, confirmed boolean DEFAULT false);
CREATE TABLE tokens (digest text PRIMARY KEY, uid uuid REFERENCES profiles ON DELETE CASCADE, purpose text NOT NULL, expires timestamptz NOT NULL);
CREATE TABLE sessions (digest text PRIMARY KEY, uid uuid REFERENCES profiles ON DELETE CASCADE, device text, seen timestamptz DEFAULT now(), expires timestamptz NOT NULL);
CREATE TABLE user_roles(uid uuid PRIMARY KEY REFERENCES profiles ON DELETE CASCADE, role text NOT NULL CHECK(role IN ('owner','administrator','moderator','development','verified_creator')));
CREATE UNIQUE INDEX one_owner ON user_roles(role) WHERE role='owner';
CREATE TABLE account_verifications (uid uuid PRIMARY KEY REFERENCES profiles ON DELETE CASCADE, verified boolean NOT NULL DEFAULT false, granted_at timestamptz, granted_by uuid REFERENCES profiles ON DELETE SET NULL, revoked_at timestamptz, revoked_by uuid REFERENCES profiles ON DELETE SET NULL, updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE verification_audit(id bigserial PRIMARY KEY, target uuid REFERENCES profiles ON DELETE SET NULL, actor uuid REFERENCES profiles ON DELETE SET NULL, state boolean NOT NULL, reason text NOT NULL, created timestamptz NOT NULL DEFAULT now());
ALTER TABLE account_verifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE verification_audit ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_roles ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON account_verifications,verification_audit,user_roles FROM PUBLIC;
CREATE TABLE follows(actor uuid REFERENCES profiles ON DELETE CASCADE,target uuid REFERENCES profiles ON DELETE CASCADE, accepted boolean NOT NULL, favorite boolean DEFAULT false, close_friend boolean DEFAULT false, PRIMARY KEY(actor,target), CHECK(actor<>target));
CREATE TABLE boundaries(actor uuid REFERENCES profiles ON DELETE CASCADE,target uuid REFERENCES profiles ON DELETE CASCADE,kind text CHECK(kind IN ('block','mute','restrict','close')),PRIMARY KEY(actor,target,kind),CHECK(actor<>target));
CREATE TABLE media(id uuid PRIMARY KEY,owner uuid REFERENCES profiles ON DELETE CASCADE, mime text NOT NULL, bytes integer NOT NULL CHECK(bytes>0), payload bytea NOT NULL);
CREATE TABLE posts(id bigserial PRIMARY KEY,author uuid NOT NULL REFERENCES profiles ON DELETE CASCADE,kind text NOT NULL CHECK(kind IN ('post','reel','story')),caption text NOT NULL,location text DEFAULT '',alt text DEFAULT '',audience text NOT NULL DEFAULT 'followers',published timestamptz NOT NULL DEFAULT now(), archived boolean DEFAULT false, pinned boolean DEFAULT false, comments_on boolean DEFAULT true, hide_likes boolean DEFAULT false, extras jsonb NOT NULL DEFAULT '{}');
CREATE INDEX feed_cursor ON posts(kind,published DESC,id DESC);
CREATE INDEX profile_posts ON posts(author,id DESC);
CREATE TABLE post_media(post bigint REFERENCES posts ON DELETE CASCADE,media uuid UNIQUE REFERENCES media ON DELETE CASCADE,seq integer NOT NULL,PRIMARY KEY(post,seq));
CREATE TABLE reactions(post bigint REFERENCES posts ON DELETE CASCADE,actor uuid REFERENCES profiles ON DELETE CASCADE,kind text CHECK(kind IN ('like','save','hide','view','highlight')),collection text DEFAULT '',PRIMARY KEY(post,actor,kind));
CREATE TABLE comments(id bigserial PRIMARY KEY,post bigint REFERENCES posts ON DELETE CASCADE,author uuid REFERENCES profiles ON DELETE CASCADE,parent bigint REFERENCES comments ON DELETE CASCADE,body text NOT NULL,pinned boolean DEFAULT false, created timestamptz DEFAULT now());
CREATE INDEX comments_post ON comments(post,id);
CREATE TABLE comment_likes(comment bigint REFERENCES comments ON DELETE CASCADE,actor uuid REFERENCES profiles ON DELETE CASCADE,PRIMARY KEY(comment,actor));
CREATE TABLE story_answers(post bigint REFERENCES posts ON DELETE CASCADE,actor uuid REFERENCES profiles ON DELETE CASCADE,answer text NOT NULL,PRIMARY KEY(post,actor));
CREATE TABLE drafts(id bigserial PRIMARY KEY,actor uuid REFERENCES profiles ON DELETE CASCADE,body jsonb NOT NULL,created timestamptz DEFAULT now());
CREATE TABLE rooms(id uuid PRIMARY KEY,title text NOT NULL DEFAULT '',creator uuid REFERENCES profiles ON DELETE SET NULL,pair text UNIQUE,created timestamptz DEFAULT now());
CREATE TABLE members(room uuid REFERENCES rooms ON DELETE CASCADE,uid uuid REFERENCES profiles ON DELETE CASCADE,seen bigint DEFAULT 0,pinned boolean DEFAULT false,muted boolean DEFAULT false,PRIMARY KEY(room,uid));
CREATE TABLE messages(id bigserial PRIMARY KEY,room uuid REFERENCES rooms ON DELETE CASCADE,sender uuid REFERENCES profiles ON DELETE CASCADE,body text DEFAULT '',media uuid REFERENCES media ON DELETE SET NULL,reply bigint REFERENCES messages ON DELETE SET NULL,created timestamptz DEFAULT now());
CREATE INDEX room_messages ON messages(room,id DESC);
CREATE TABLE message_reactions(message bigint REFERENCES messages ON DELETE CASCADE,actor uuid REFERENCES profiles ON DELETE CASCADE,emoji text NOT NULL, PRIMARY KEY(message,actor));
CREATE TABLE notices(id bigserial PRIMARY KEY,recipient uuid REFERENCES profiles ON DELETE CASCADE,actor uuid REFERENCES profiles ON DELETE CASCADE,kind text NOT NULL,ref text DEFAULT '',seen boolean DEFAULT false,created timestamptz DEFAULT now());
CREATE INDEX user_notices ON notices(recipient,id DESC);
CREATE TABLE reports(id bigserial PRIMARY KEY,actor uuid REFERENCES profiles ON DELETE SET NULL,target text NOT NULL,reason text NOT NULL,status text DEFAULT 'open',created timestamptz DEFAULT now());
CREATE TABLE applications(id uuid PRIMARY KEY,email text NOT NULL,position text NOT NULL,details jsonb NOT NULL,status text DEFAULT 'Pending',created timestamptz DEFAULT now(), UNIQUE(email,position));
CREATE TABLE delivery(id uuid PRIMARY KEY,application uuid REFERENCES applications ON DELETE CASCADE,recipient text NOT NULL,subject text NOT NULL,html text NOT NULL,status text DEFAULT 'queued',tries integer DEFAULT 0,next_try timestamptz DEFAULT now(),provider_id text,last_error text DEFAULT '',created timestamptz DEFAULT now());
CREATE TABLE config(key text PRIMARY KEY,value jsonb NOT NULL);
CREATE TABLE brand_assets(name text PRIMARY KEY,mime text NOT NULL,bytes bytea NOT NULL);
CREATE TABLE admin_audit(id bigserial PRIMARY KEY,actor uuid REFERENCES profiles ON DELETE SET NULL,action text NOT NULL,target text,created timestamptz DEFAULT now());
CREATE TABLE search_history(actor uuid REFERENCES profiles ON DELETE CASCADE,term text NOT NULL,created timestamptz DEFAULT now(),PRIMARY KEY(actor,term));
CREATE TABLE push_subscriptions(actor uuid REFERENCES profiles ON DELETE CASCADE,endpoint text PRIMARY KEY,subscription jsonb NOT NULL);
CREATE TABLE login_activity(uid uuid REFERENCES profiles ON DELETE CASCADE,device text,created timestamptz DEFAULT now());
CREATE INDEX follows_target ON follows(target,accepted);
CREATE INDEX member_rooms ON members(uid);
CREATE TABLE rate_limits(bucket text PRIMARY KEY, hits integer NOT NULL,expires timestamptz NOT NULL);
CREATE FUNCTION blocked(a uuid,b uuid) RETURNS boolean LANGUAGE sql STABLE AS $$
SELECT EXISTS(SELECT FROM boundaries WHERE kind='block' AND ((actor=a AND target=b) OR (actor=b AND target=a))) $$;
CREATE FUNCTION permitted(a uuid,b uuid) RETURNS boolean LANGUAGE sql STABLE AS $$
SELECT EXISTS(SELECT FROM profiles p WHERE p.id=b AND p.active AND NOT p.suspended AND NOT blocked(a,b)
AND (a=b OR NOT p.private OR EXISTS(SELECT FROM follows WHERE actor=a AND target=b AND accepted))) $$;
CREATE FUNCTION visible(a uuid,p posts) RETURNS boolean LANGUAGE sql STABLE AS $$
SELECT permitted(a,p.author) AND (p.author=a OR (NOT p.archived AND p.published<=now()
AND (p.audience<>'close' OR EXISTS(SELECT FROM boundaries WHERE actor=p.author AND target=a AND kind='close'))
AND (p.kind<>'story' OR p.published>now()-interval '24 hours' OR EXISTS(SELECT FROM reactions WHERE post=p.id AND actor=p.author AND kind='highlight')))) $$;
CREATE FUNCTION verify_account(target_id uuid,new_state boolean,private_reason text) RETURNS boolean LANGUAGE plpgsql AS $$
DECLARE owner_id uuid := nullif(current_setting('vyra.actor',true),'')::uuid;
BEGIN
 IF NOT EXISTS(SELECT FROM user_roles WHERE uid=owner_id AND role='owner') THEN RAISE EXCEPTION 'Owner required' USING ERRCODE='42501'; END IF;
 PERFORM id FROM profiles WHERE id=target_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Account unavailable'; END IF;
 IF coalesce((SELECT verified FROM account_verifications WHERE uid=target_id),false)=new_state THEN RETURN false; END IF;
 INSERT INTO account_verifications(uid,verified,granted_at,granted_by,revoked_at,revoked_by)
 VALUES(target_id,new_state,CASE WHEN new_state THEN now() END,CASE WHEN new_state THEN owner_id END,CASE WHEN NOT new_state THEN now() END,CASE WHEN NOT new_state THEN owner_id END)
 ON CONFLICT(uid) DO UPDATE SET verified=new_state,updated_at=now(),
 granted_at=CASE WHEN new_state THEN now() ELSE account_verifications.granted_at END,
 granted_by=CASE WHEN new_state THEN owner_id ELSE account_verifications.granted_by END,
 revoked_at=CASE WHEN NOT new_state THEN now() ELSE NULL END,revoked_by=CASE WHEN NOT new_state THEN owner_id ELSE NULL END;
 INSERT INTO verification_audit(target,actor,state,reason) VALUES(target_id,owner_id,new_state,private_reason);
 IF new_state THEN INSERT INTO notices(recipient,kind) VALUES(target_id,'verified'); END IF;
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION verify_account(uuid,boolean,text) FROM PUBLIC;
DO $$ DECLARE t record; BEGIN FOR t IN SELECT tablename FROM pg_tables WHERE schemaname=current_schema() LOOP EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY',t.tablename); END LOOP; END $$;
