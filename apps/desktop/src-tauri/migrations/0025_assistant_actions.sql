CREATE TABLE assistant_permissions(project_ref TEXT NOT NULL,user_id TEXT NOT NULL,id TEXT NOT NULL,PRIMARY KEY(project_ref,user_id,id));
CREATE TABLE assistant_receipts(project_ref TEXT NOT NULL,user_id TEXT NOT NULL,id TEXT NOT NULL,payload TEXT NOT NULL,PRIMARY KEY(project_ref,user_id,id));
