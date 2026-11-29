CREATE TABLE planning_details (
 project_ref TEXT NOT NULL,user_id TEXT NOT NULL,kind TEXT NOT NULL CHECK(kind IN ('event','goal')),
 id TEXT NOT NULL,payload TEXT NOT NULL,PRIMARY KEY(project_ref,user_id,kind,id)
);
CREATE TRIGGER planning_event_deleted AFTER DELETE ON calendar_events BEGIN
 DELETE FROM planning_details WHERE project_ref=OLD.project_ref AND user_id=OLD.user_id AND kind='event' AND id=OLD.id;
END;
CREATE TRIGGER planning_goal_deleted AFTER DELETE ON goals BEGIN
 DELETE FROM planning_details WHERE project_ref=OLD.project_ref AND user_id=OLD.user_id AND kind='goal' AND id=OLD.id;
END;
