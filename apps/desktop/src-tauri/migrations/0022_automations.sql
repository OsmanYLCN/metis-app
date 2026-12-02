CREATE TABLE automation_rules(project_ref TEXT NOT NULL,user_id TEXT NOT NULL,id TEXT NOT NULL,payload TEXT NOT NULL,PRIMARY KEY(project_ref,user_id,id));
CREATE TABLE automation_runs(project_ref TEXT NOT NULL,user_id TEXT NOT NULL,id TEXT NOT NULL,rule_id TEXT NOT NULL,event_key TEXT NOT NULL,status TEXT NOT NULL,output_kind TEXT NOT NULL,output_id TEXT NOT NULL,title TEXT NOT NULL,message TEXT NOT NULL,created_at TEXT NOT NULL,PRIMARY KEY(project_ref,user_id,id));
CREATE TABLE automation_messages(project_ref TEXT NOT NULL,user_id TEXT NOT NULL,id TEXT NOT NULL,title TEXT NOT NULL,body TEXT NOT NULL,source_kind TEXT NOT NULL,source_id TEXT NOT NULL,is_read INTEGER NOT NULL DEFAULT 0,created_at TEXT NOT NULL,PRIMARY KEY(project_ref,user_id,id));
CREATE TABLE automation_settings(project_ref TEXT NOT NULL,user_id TEXT NOT NULL,enabled INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(project_ref,user_id));
CREATE INDEX automation_history ON automation_runs(project_ref,user_id,created_at DESC,id);
