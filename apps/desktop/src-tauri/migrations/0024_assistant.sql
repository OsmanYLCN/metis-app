CREATE TABLE assistant_threads(project_ref TEXT NOT NULL,user_id TEXT NOT NULL,id TEXT NOT NULL,payload TEXT NOT NULL,PRIMARY KEY(project_ref,user_id,id));
