-- Package 3 completion. Run once after 0011; contains no credentials.
BEGIN;
CREATE FUNCTION metis.valid_domain_payload_v11(kind text,p jsonb) RETURNS boolean
LANGUAGE plpgsql STABLE SET search_path=pg_catalog AS $$
BEGIN
 IF p ? 'plan' THEN
  RETURN kind IN ('event','goal') AND metis.valid_base_domain_payload(kind,p-'plan') AND coalesce(metis.valid_calendar_goal_plan(kind,p->'plan',p),false);
 END IF;
 RETURN metis.valid_base_domain_payload(kind,p);
END; $$;

CREATE FUNCTION metis.valid_cadence_payload(kind text,p jsonb) RETURNS boolean
LANGUAGE plpgsql STABLE SET search_path=pg_catalog AS $$
DECLARE fields text[]; step jsonb; ids text[]:=ARRAY[]::text[]; n numeric; ep jsonb;
BEGIN
 IF jsonb_typeof(p) IS DISTINCT FROM 'object' OR octet_length(p::text)>20000 THEN RETURN false; END IF;
 fields:=CASE kind WHEN 'practice' THEN ARRAY['title','details','mode','startDate','timeZone','recurrence','steps','target','unit','goalId','projectId','paused']
 WHEN 'checkin' THEN ARRAY['title','ruleId','day','stepId','value','target'] END;
 IF fields IS NULL OR NOT p ?& fields OR (SELECT count(*) FROM jsonb_object_keys(p))<>cardinality(fields) OR NOT metis.valid_record_text(p->'title',200,false) THEN RETURN false; END IF;
 IF jsonb_typeof(p->'target') IS DISTINCT FROM 'number' THEN RETURN false; END IF;n:=(p->>'target')::numeric;IF n<>trunc(n) OR n NOT BETWEEN 1 AND 10000 THEN RETURN false; END IF;
 IF kind='checkin' THEN
  IF jsonb_typeof(p->'ruleId') IS DISTINCT FROM 'string' OR p->>'ruleId' !~ '^[0-9a-f]{32}$' OR p->>'ruleId'='00000000000000000000000000000000'
   OR jsonb_typeof(p->'stepId') IS DISTINCT FROM 'string' OR (p->>'stepId'<>'habit' AND (p->>'stepId' !~ '^[0-9a-f]{32}$' OR p->>'stepId'='00000000000000000000000000000000'))
   OR NOT metis.valid_record_date(p->>'day') OR jsonb_typeof(p->'value') IS DISTINCT FROM 'number' THEN RETURN false; END IF;
  n:=(p->>'value')::numeric;
  RETURN n=trunc(n) AND n BETWEEN 0 AND 10000 AND (p->>'stepId'='habit' OR (n<=1 AND (p->>'target')::numeric<=30));
 END IF;
 IF NOT metis.valid_record_text(p->'details',5000,true) OR NOT metis.valid_record_text(p->'unit',40,false) OR jsonb_typeof(p->'mode') IS DISTINCT FROM 'string'
 OR p->>'mode' NOT IN ('habit','routine','task') OR jsonb_typeof(p->'paused') IS DISTINCT FROM 'boolean' OR jsonb_typeof(p->'steps') IS DISTINCT FROM 'array' OR jsonb_array_length(p->'steps')>30 THEN RETURN false; END IF;
 FOREACH fields SLICE 1 IN ARRAY ARRAY[ARRAY['goalId'],ARRAY['projectId']] LOOP
  IF p->fields[1]<>'null'::jsonb AND (jsonb_typeof(p->fields[1])<>'string' OR p->>fields[1] !~ '^[0-9a-f]{32}$' OR p->>fields[1]='00000000000000000000000000000000') THEN RETURN false; END IF;
 END LOOP;
 FOR step IN SELECT * FROM jsonb_array_elements(p->'steps') LOOP
  IF jsonb_typeof(step) IS DISTINCT FROM 'object' OR NOT step ?& ARRAY['id','title'] OR (SELECT count(*) FROM jsonb_object_keys(step))<>2 OR jsonb_typeof(step->'id') IS DISTINCT FROM 'string'
  OR step->>'id' !~ '^[0-9a-f]{32}$' OR step->>'id'='00000000000000000000000000000000' OR step->>'id'=ANY(ids) OR NOT metis.valid_record_text(step->'title',200,false) THEN RETURN false; END IF;
  ids:=array_append(ids,step->>'id');
 END LOOP;
 IF (p->>'mode'='routine' AND (cardinality(ids)=0 OR p->>'target'<>'1')) OR (p->>'mode'<>'routine' AND cardinality(ids)>0)
 OR (p->>'mode'='task' AND p->>'target'<>'1') OR (p->>'mode'<>'task' AND p->'projectId'<>'null'::jsonb) OR p->>'timeZone'='floating' THEN RETURN false; END IF;
 ep:=jsonb_build_object('timeZone',p->'timeZone','recurrence',p->'recurrence','exceptions','[]'::jsonb,'taskId',NULL,'category','event');
 RETURN metis.valid_record_date(p->>'startDate') AND coalesce(metis.valid_calendar_goal_plan('event',ep,jsonb_build_object('eventDate',p->'startDate','startTime',NULL,'endTime',NULL)),false);
EXCEPTION WHEN invalid_text_representation OR numeric_value_out_of_range THEN RETURN false;
END; $$;
CREATE OR REPLACE FUNCTION metis.valid_domain_payload(kind text,p jsonb) RETURNS boolean
LANGUAGE sql STABLE SET search_path=pg_catalog AS $$
 SELECT CASE WHEN kind IN ('practice','checkin') THEN coalesce(metis.valid_cadence_payload(kind,p),false) ELSE metis.valid_domain_payload_v11(kind,p) END
$$;
ALTER TABLE metis.domain_records DROP CONSTRAINT domain_records_kind_check;
ALTER TABLE metis.domain_records ADD CONSTRAINT domain_records_kind_check CHECK(kind IN ('goal','event','finance','budget','practice','checkin'));
ALTER TABLE metis.changes DROP CONSTRAINT changes_entity_check;
ALTER TABLE metis.changes ADD CONSTRAINT changes_entity_check CHECK(entity IN ('task','note','project','goal','event','finance','budget','practice','checkin'));
CREATE OR REPLACE FUNCTION metis.apply_domain_write(p_user uuid,p_operation uuid,p_id uuid,p_kind text,p_action text,p_expected bigint,p_payload jsonb)
RETURNS TABLE(outcome text,applied_revision bigint)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE claims jsonb:=coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb;
 req jsonb; receipt metis.domain_operations%ROWTYPE; current_entry metis.domain_records%ROWTYPE; rev bigint; stamp timestamptz; merged jsonb; ref record; entry_found boolean; source_entry metis.domain_records%ROWTYPE;
BEGIN
 IF session_user<>'metis_writer' OR p_user IS NULL OR p_user IS DISTINCT FROM (claims->>'sub')::uuid
 OR (claims->>'role') IS DISTINCT FROM 'authenticated' OR (claims->>'is_anonymous') IS DISTINCT FROM 'false'
 OR p_operation IS NULL OR p_operation='00000000-0000-0000-0000-000000000000'
 OR p_id IS NULL OR p_id='00000000-0000-0000-0000-000000000000'
 OR p_kind IS NULL OR p_kind NOT IN ('goal','event','finance','budget','practice','checkin') OR p_action IS NULL OR p_action NOT IN ('create','update','delete')
 OR p_expected IS NULL OR (p_action='create' AND p_expected<>0) OR (p_action<>'create' AND p_expected<1)
 OR p_payload IS NULL OR jsonb_typeof(p_payload)<>'object' THEN
 RETURN QUERY SELECT 'invalid'::text,NULL::bigint; RETURN; END IF;
 IF p_action='delete' THEN
  IF p_payload<>'{}'::jsonb THEN RETURN QUERY SELECT 'invalid'::text,NULL::bigint; RETURN; END IF;
 ELSE
  IF NOT metis.valid_domain_payload(p_kind,p_payload) THEN RETURN QUERY SELECT 'invalid'::text,NULL::bigint; RETURN; END IF;
 END IF;
 req:=jsonb_build_object('id',p_id,'kind',p_kind,'action',p_action,'expectedRevision',p_expected,'payload',p_payload);
 -- Account lock also serializes concurrent creates on previously absent IDs.
 PERFORM pg_advisory_xact_lock(hashtextextended('domain:'||p_user::text,0));
 SELECT * INTO receipt FROM metis.domain_operations WHERE user_id=p_user AND operation_id=p_operation;
 IF FOUND THEN RETURN QUERY SELECT CASE WHEN receipt.request=req THEN 'replay' ELSE 'operation_conflict' END,
 CASE WHEN receipt.request=req THEN receipt.applied_revision ELSE NULL END; RETURN; END IF;
 SELECT * INTO current_entry FROM metis.domain_records WHERE user_id=p_user AND id=p_id FOR UPDATE;
 entry_found:=FOUND;
 merged:=p_payload;
 IF p_action='update' AND NOT p_payload ? 'plan' AND current_entry.payload ? 'plan' THEN merged:=p_payload||jsonb_build_object('plan',current_entry.payload->'plan'); END IF;
 IF p_action<>'delete' THEN
  IF NOT metis.valid_domain_payload(p_kind,merged) THEN RETURN QUERY SELECT 'invalid'::text,NULL::bigint; RETURN; END IF;
  FOR ref IN SELECT * FROM metis.planning_refs(p_kind,merged->'plan')
   EXCEPT SELECT * FROM metis.planning_refs(p_kind,current_entry.payload->'plan') LOOP
   IF ref.entity='task' THEN
    IF NOT EXISTS(SELECT 1 FROM metis.tasks WHERE user_id=p_user AND id=ref.id::uuid AND deleted_at IS NULL) THEN RETURN QUERY SELECT 'invalid'::text,NULL::bigint; RETURN; END IF;
   ELSE
    IF NOT EXISTS(SELECT 1 FROM metis.workspace_entries WHERE user_id=p_user AND id=ref.id::uuid AND kind='project' AND deleted_at IS NULL) THEN RETURN QUERY SELECT 'invalid'::text,NULL::bigint; RETURN; END IF;
   END IF;
  END LOOP;
 END IF;

 IF p_kind='practice' AND p_action<>'delete' THEN
  IF entry_found AND current_entry.payload->>'mode' IS DISTINCT FROM merged->>'mode' THEN RETURN QUERY SELECT 'invalid'::text,NULL::bigint; RETURN; END IF;
  IF merged->>'goalId' IS NOT NULL AND merged->>'goalId' IS DISTINCT FROM current_entry.payload->>'goalId'
   AND NOT EXISTS(SELECT 1 FROM metis.domain_records WHERE user_id=p_user AND id=(merged->>'goalId')::uuid AND kind='goal' AND deleted_at IS NULL) THEN RETURN QUERY SELECT 'invalid'::text,NULL::bigint; RETURN; END IF;
  IF merged->>'projectId' IS NOT NULL AND merged->>'projectId' IS DISTINCT FROM current_entry.payload->>'projectId'
   AND NOT EXISTS(SELECT 1 FROM metis.workspace_entries WHERE user_id=p_user AND id=(merged->>'projectId')::uuid AND kind='project' AND deleted_at IS NULL) THEN RETURN QUERY SELECT 'invalid'::text,NULL::bigint; RETURN; END IF;
 END IF;
 IF p_kind='checkin' AND p_action<>'delete' THEN
  IF p_id::text<>left(encode(sha256(convert_to('metis-log-v1:'||p_user::text||':'||(merged->>'ruleId')||':'||(merged->>'day')||':'||(merged->>'stepId'),'UTF8')),'hex'),32)::uuid::text THEN RETURN QUERY SELECT 'invalid'::text,NULL::bigint; RETURN; END IF;
  IF entry_found AND current_entry.payload-'value'<>merged-'value' THEN RETURN QUERY SELECT 'invalid'::text,NULL::bigint; RETURN; END IF;
  SELECT * INTO source_entry FROM metis.domain_records WHERE user_id=p_user AND id=(merged->>'ruleId')::uuid AND kind='practice';
  IF NOT FOUND OR source_entry.deleted_at IS NOT NULL OR source_entry.payload->>'mode'='task'
  OR (source_entry.payload->>'mode'='habit' AND merged->>'stepId'<>'habit') OR (source_entry.payload->>'mode'='routine' AND merged->>'stepId'='habit') THEN RETURN QUERY SELECT 'invalid'::text,NULL::bigint; RETURN; END IF;
  -- A previously valid offline check-in may arrive after its schedule/steps changed.
  -- Preserve its original denominator; ownership, identity and value remain strict.
  IF (merged->>'day')::date>(clock_timestamp() AT TIME ZONE (source_entry.payload->>'timeZone'))::date THEN RETURN QUERY SELECT 'invalid'::text,NULL::bigint; RETURN; END IF;
 END IF;
 IF p_action='create' THEN
  IF entry_found THEN RETURN QUERY SELECT 'conflict'::text,NULL::bigint; RETURN; END IF;
  INSERT INTO metis.domain_records(user_id,id,kind,payload) VALUES(p_user,p_id,p_kind,merged) RETURNING revision INTO rev;
 ELSE
  IF NOT entry_found OR current_entry.kind<>p_kind OR current_entry.deleted_at IS NOT NULL THEN RETURN QUERY SELECT 'not_found'::text,NULL::bigint; RETURN; END IF;
  IF current_entry.revision<>p_expected OR p_expected=9223372036854775807 THEN RETURN QUERY SELECT 'conflict'::text,NULL::bigint; RETURN; END IF;
  stamp:=greatest(clock_timestamp(),current_entry.updated_at);
  UPDATE metis.domain_records SET payload=CASE WHEN p_action='delete' THEN payload ELSE merged END,
   revision=revision+1,updated_at=stamp,deleted_at=CASE WHEN p_action='delete' THEN stamp ELSE NULL END
  WHERE user_id=p_user AND id=p_id RETURNING revision INTO rev;
 END IF;
 INSERT INTO metis.domain_operations VALUES(p_user,p_operation,req,rev);
 RETURN QUERY SELECT 'applied'::text,rev;
EXCEPTION WHEN unique_violation THEN
 -- Natural-key conflicts roll back mutation, counter and receipt together.
 RETURN QUERY SELECT 'conflict'::text,NULL::bigint;
END; $$;


REVOKE ALL ON FUNCTION metis.valid_domain_payload_v11(text,jsonb),metis.valid_cadence_payload(text,jsonb) FROM PUBLIC,anon,authenticated,service_role,metis_reader,metis_writer;
INSERT INTO metis.schema_migrations(version,name) VALUES(12,'cadence');
COMMIT;
