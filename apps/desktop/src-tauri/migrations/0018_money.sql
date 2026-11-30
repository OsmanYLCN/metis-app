CREATE TABLE money_records (
 project_ref TEXT NOT NULL,user_id TEXT NOT NULL,kind TEXT NOT NULL CHECK(kind IN('account','transfer')),id TEXT NOT NULL,
 payload TEXT NOT NULL,PRIMARY KEY(project_ref,user_id,kind,id)
);
CREATE TABLE money_details (
 project_ref TEXT NOT NULL,user_id TEXT NOT NULL,id TEXT NOT NULL,payload TEXT NOT NULL,
 PRIMARY KEY(project_ref,user_id,id)
);
CREATE TABLE money_history (
 project_ref TEXT NOT NULL,user_id TEXT NOT NULL,id TEXT NOT NULL,kind TEXT NOT NULL,record_id TEXT NOT NULL,
 before_payload TEXT NOT NULL,after_payload TEXT NOT NULL,created_at TEXT NOT NULL DEFAULT(strftime('%Y-%m-%dT%H:%M:%fZ','now')),
 PRIMARY KEY(project_ref,user_id,id)
);
CREATE INDEX money_history_record ON money_history(project_ref,user_id,kind,record_id,created_at);
-- Old entries keep their original IDs, revisions and sync receipts. A missing
-- account is explicitly unassigned, never silently attributed to a bank account.
CREATE VIEW finance_reporting_entries AS
 SELECT f.* FROM finance_entries f LEFT JOIN money_details d
 ON d.project_ref=f.project_ref AND d.user_id=f.user_id AND d.id=f.id
 WHERE coalesce(json_extract(d.payload,'$.voided'),0)=0;
