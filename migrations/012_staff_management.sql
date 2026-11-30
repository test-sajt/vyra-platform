ALTER TABLE user_roles DROP CONSTRAINT user_roles_role_check;
ALTER TABLE user_roles ADD CONSTRAINT user_roles_role_check CHECK(role IN ('owner','administrator','moderator','development','head_development','deputy_development','senior_developer','junior_developer','support','qa_tester','verified_creator'));
ALTER TABLE user_roles ADD COLUMN assigned_at timestamptz;
ALTER TABLE user_roles ADD COLUMN granted_by uuid REFERENCES profiles ON DELETE SET NULL;
CREATE INDEX user_roles_by_role ON user_roles(role,uid);
ALTER TABLE admin_audit ADD COLUMN details jsonb NOT NULL DEFAULT '{}';
ALTER TABLE profiles ADD COLUMN suspension_until timestamptz;
ALTER TABLE profiles ADD CONSTRAINT suspension_expiry_requires_suspension CHECK (suspension_until IS NULL OR suspended);
CREATE INDEX profiles_suspension_expiry ON profiles(suspension_until) WHERE suspended AND suspension_until IS NOT NULL;
