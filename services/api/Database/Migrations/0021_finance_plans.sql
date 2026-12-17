-- E2: one revisioned snapshot per verified account. Never store the screen PIN.
BEGIN;
CREATE TABLE IF NOT EXISTS metis.finance_plans(
 owner_id uuid PRIMARY KEY,
 revision bigint NOT NULL CHECK(revision>0),
 payload jsonb NOT NULL CHECK(jsonb_typeof(payload)='object' AND octet_length(payload::text)<=8388608)
);
ALTER TABLE metis.finance_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE metis.finance_plans FORCE ROW LEVEL SECURITY;
REVOKE ALL ON metis.finance_plans FROM PUBLIC,anon,authenticated,service_role,metis_reader,metis_writer;
GRANT SELECT,INSERT,UPDATE(payload,revision) ON metis.finance_plans TO metis_writer;
DROP POLICY IF EXISTS finance_plan_owner ON metis.finance_plans;
CREATE POLICY finance_plan_owner ON metis.finance_plans FOR ALL TO metis_writer
 USING(owner_id::text=(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub'))
 WITH CHECK(owner_id::text=(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub'));
INSERT INTO metis.schema_migrations(version,name) VALUES(21,'finance_plans') ON CONFLICT(version) DO NOTHING;
COMMIT;
