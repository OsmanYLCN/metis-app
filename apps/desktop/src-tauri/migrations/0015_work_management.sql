CREATE TABLE work_details (
 project_ref TEXT NOT NULL,user_id TEXT NOT NULL,kind TEXT NOT NULL CHECK(kind IN ('task','project')),id TEXT NOT NULL,
 payload TEXT NOT NULL,revision INTEGER NOT NULL CHECK(revision>0),
 lifecycle TEXT NOT NULL CHECK(lifecycle IN ('active','archived','trashed')),stage TEXT NOT NULL,parent_id TEXT NOT NULL,
 updated_at TEXT NOT NULL DEFAULT(strftime('%Y-%m-%dT%H:%M:%fZ','now')),
 PRIMARY KEY(project_ref,user_id,kind,id)
);
CREATE INDEX work_lifecycle ON work_details(project_ref,user_id,kind,lifecycle,stage);
CREATE TABLE work_history (
 project_ref TEXT NOT NULL,user_id TEXT NOT NULL,id TEXT NOT NULL DEFAULT(lower(hex(randomblob(16)))),
 kind TEXT NOT NULL,record_id TEXT NOT NULL,action TEXT NOT NULL,summary TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT(strftime('%Y-%m-%dT%H:%M:%fZ','now')),
 PRIMARY KEY(project_ref,user_id,id)
);
CREATE INDEX work_record_history ON work_history(project_ref,user_id,kind,record_id,created_at);
CREATE TRIGGER work_task_created AFTER INSERT ON tasks BEGIN
 INSERT INTO work_history(project_ref,user_id,kind,record_id,action,summary) VALUES(NEW.project_ref,NEW.user_id,'task',NEW.id,'created',NEW.title);
END;
CREATE TRIGGER work_task_updated AFTER UPDATE ON tasks WHEN OLD.title<>NEW.title OR OLD.completed<>NEW.completed BEGIN
 INSERT INTO work_history(project_ref,user_id,kind,record_id,action,summary) VALUES(NEW.project_ref,NEW.user_id,'task',NEW.id,CASE WHEN OLD.completed<>NEW.completed THEN CASE WHEN NEW.completed=1 THEN 'completed' ELSE 'reopened' END ELSE 'renamed' END,NEW.title);
END;
CREATE TRIGGER work_project_created AFTER INSERT ON workspace_entries WHEN NEW.kind='project' BEGIN
 INSERT INTO work_history(project_ref,user_id,kind,record_id,action,summary) VALUES(NEW.project_ref,NEW.user_id,'project',NEW.id,'created',NEW.title);
END;
CREATE TRIGGER work_project_updated AFTER UPDATE ON workspace_entries WHEN NEW.kind='project' AND (OLD.title<>NEW.title OR OLD.body<>NEW.body OR OLD.state<>NEW.state) BEGIN
 INSERT INTO work_history(project_ref,user_id,kind,record_id,action,summary) VALUES(NEW.project_ref,NEW.user_id,'project',NEW.id,'edited',NEW.title);
END;
CREATE TRIGGER work_task_deleted AFTER DELETE ON tasks BEGIN
 DELETE FROM work_details WHERE project_ref=OLD.project_ref AND user_id=OLD.user_id AND kind='task' AND id=OLD.id;
END;
CREATE TRIGGER work_project_deleted AFTER DELETE ON workspace_entries WHEN OLD.kind='project' BEGIN
 DELETE FROM work_details WHERE project_ref=OLD.project_ref AND user_id=OLD.user_id AND kind='project' AND id=OLD.id;
END;

CREATE VIEW active_tasks AS SELECT t.* FROM tasks t WHERE NOT EXISTS(SELECT 1 FROM work_details w WHERE w.project_ref=t.project_ref AND w.user_id=t.user_id AND w.kind='task' AND w.id=t.id AND w.lifecycle<>'active');
CREATE VIEW active_workspace_entries AS SELECT e.* FROM workspace_entries e WHERE NOT EXISTS(SELECT 1 FROM work_details w WHERE w.project_ref=e.project_ref AND w.user_id=e.user_id AND w.kind=e.kind AND w.id=e.id AND w.lifecycle<>'active');
