
CREATE TABLE cadence_records (
 project_ref TEXT NOT NULL,user_id TEXT NOT NULL,kind TEXT NOT NULL CHECK(kind IN ('practice','checkin')),id TEXT NOT NULL,
 source_id TEXT NOT NULL DEFAULT '',day TEXT NOT NULL DEFAULT '',payload TEXT NOT NULL,revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>0),
 created_at TEXT NOT NULL DEFAULT(strftime('%Y-%m-%dT%H:%M:%fZ','now')),updated_at TEXT NOT NULL DEFAULT(strftime('%Y-%m-%dT%H:%M:%fZ','now')),
 PRIMARY KEY(project_ref,user_id,kind,id)
);
CREATE TABLE cadence_generated (
 project_ref TEXT NOT NULL,user_id TEXT NOT NULL,rule_id TEXT NOT NULL,day TEXT NOT NULL,task_id TEXT NOT NULL,
 PRIMARY KEY(project_ref,user_id,rule_id,day)
);
CREATE TABLE cadence_settings (
 project_ref TEXT NOT NULL,user_id TEXT NOT NULL,enabled INTEGER NOT NULL DEFAULT 0 CHECK(enabled IN(0,1)),
 PRIMARY KEY(project_ref,user_id)
);
CREATE INDEX cadence_log_day ON cadence_records(project_ref,user_id,kind,day,source_id);
