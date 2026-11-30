INSERT INTO features(key,enabled) VALUES ('registration',true),('uploads',true),('calls',true),('recruitment',true),('creator_program',true) ON CONFLICT(key) DO NOTHING;
