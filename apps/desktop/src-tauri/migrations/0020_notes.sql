CREATE TABLE note_details(project_ref TEXT NOT NULL,user_id TEXT NOT NULL,id TEXT NOT NULL,payload TEXT NOT NULL,PRIMARY KEY(project_ref,user_id,id));
CREATE TABLE note_history(project_ref TEXT NOT NULL,user_id TEXT NOT NULL,id TEXT NOT NULL,record_id TEXT NOT NULL,payload TEXT NOT NULL,version INTEGER NOT NULL CHECK(version>0),created_at TEXT NOT NULL DEFAULT(strftime('%Y-%m-%dT%H:%M:%fZ','now')),PRIMARY KEY(project_ref,user_id,id));
CREATE INDEX note_history_record ON note_history(project_ref,user_id,record_id,created_at);
DROP VIEW active_workspace_entries;
CREATE VIEW active_workspace_entries AS SELECT e.* FROM workspace_entries e
 WHERE NOT EXISTS(SELECT 1 FROM work_details w WHERE w.project_ref=e.project_ref AND w.user_id=e.user_id AND w.kind=e.kind AND w.id=e.id AND w.lifecycle<>'active')
 AND (e.kind<>'note' OR NOT EXISTS(SELECT 1 FROM note_details n WHERE n.project_ref=e.project_ref AND n.user_id=e.user_id AND n.id=e.id AND json_extract(n.payload,'$.lifecycle')<>'active'));
