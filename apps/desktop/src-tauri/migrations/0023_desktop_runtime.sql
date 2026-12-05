CREATE TABLE desktop_preferences(project_ref TEXT NOT NULL,user_id TEXT NOT NULL,payload TEXT NOT NULL,PRIMARY KEY(project_ref,user_id));
CREATE TABLE notification_deliveries(project_ref TEXT NOT NULL,user_id TEXT NOT NULL,id TEXT NOT NULL,kind TEXT NOT NULL,source_id TEXT NOT NULL,title TEXT NOT NULL,status TEXT NOT NULL,attempts INTEGER NOT NULL,last_attempt INTEGER NOT NULL,PRIMARY KEY(project_ref,user_id,id));
CREATE TABLE desktop_scan(project_ref TEXT NOT NULL,user_id TEXT NOT NULL,offset INTEGER NOT NULL,PRIMARY KEY(project_ref,user_id));
