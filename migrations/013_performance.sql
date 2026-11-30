-- Additive indexes for existing queries; no data or permission changes.
CREATE INDEX notices_unread_recipient ON notices(recipient,actor) WHERE NOT seen;
CREATE INDEX reactions_actor_kind_post ON reactions(actor,kind,post);
CREATE INDEX sessions_uid_expires ON sessions(uid,expires);
CREATE INDEX boundaries_reverse ON boundaries(target,actor,kind);
CREATE INDEX collaborations_member_accepted ON collaborations(member,post) WHERE accepted;
CREATE INDEX drafts_actor_id ON drafts(actor,id DESC);
CREATE INDEX posts_live_kind_id ON posts(kind,id DESC) WHERE NOT archived;
