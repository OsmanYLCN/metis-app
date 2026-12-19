CREATE TABLE tracking_records (
    project_ref TEXT NOT NULL,
    user_id TEXT NOT NULL,
    id TEXT NOT NULL,
    payload TEXT NOT NULL CHECK(json_valid(payload)),
    PRIMARY KEY(project_ref,user_id,id)
);
