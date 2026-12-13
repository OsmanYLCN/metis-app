CREATE TABLE finance_plans (
    project_ref TEXT NOT NULL,
    user_id TEXT NOT NULL,
    payload TEXT NOT NULL,
    PRIMARY KEY (project_ref, user_id)
);
