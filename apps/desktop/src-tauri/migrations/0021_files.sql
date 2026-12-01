CREATE TABLE file_records(project_ref TEXT NOT NULL,user_id TEXT NOT NULL,kind TEXT NOT NULL CHECK(kind IN('file','folder')),id TEXT NOT NULL,payload TEXT NOT NULL,PRIMARY KEY(project_ref,user_id,kind,id));
CREATE TABLE file_chunks(project_ref TEXT NOT NULL,user_id TEXT NOT NULL,id TEXT NOT NULL,part INTEGER NOT NULL,hash TEXT NOT NULL,content TEXT NOT NULL,PRIMARY KEY(project_ref,user_id,id,part));
CREATE TABLE file_jobs(project_ref TEXT NOT NULL,user_id TEXT NOT NULL,id TEXT NOT NULL,uploaded TEXT NOT NULL DEFAULT '[]',PRIMARY KEY(project_ref,user_id,id));
