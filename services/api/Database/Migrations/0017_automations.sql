-- Package 6 part 1. Apply once after 0016; no secrets or placeholders.
BEGIN;
CREATE FUNCTION metis.valid_automation_payload(p jsonb) RETURNS boolean LANGUAGE plpgsql STABLE SET search_path=pg_catalog AS $$
DECLARE fields text[]:=ARRAY['title','enabled','trigger','at','timeZone','startDate','weekdays','projectId','action','actionTitle','body','lifecycle'];f text;v jsonb;n numeric;seen integer[]:=ARRAY[]::integer[];
BEGIN
 IF jsonb_typeof(p) IS DISTINCT FROM 'object' OR NOT p ?& fields OR (SELECT count(*) FROM jsonb_object_keys(p))<>12 THEN RETURN false;END IF;
 FOREACH f IN ARRAY ARRAY['title','actionTitle','trigger','at','timeZone','startDate','action','lifecycle'] LOOP
  IF jsonb_typeof(p->f) IS DISTINCT FROM 'string' OR char_length(p->>f)=0 OR p->>f<>btrim(p->>f) OR p->>f~'[[:cntrl:]]' THEN RETURN false;END IF;
 END LOOP;
 IF char_length(p->>'title')>200 OR char_length(p->>'actionTitle')>200 OR jsonb_typeof(p->'body') IS DISTINCT FROM 'string' OR char_length(p->>'body')>3000 OR jsonb_typeof(p->'enabled') IS DISTINCT FROM 'boolean' OR p->>'trigger' NOT IN('daily','taskDue') OR p->>'action' NOT IN('notify','task','note') OR (p->>'trigger'='taskDue' AND p->>'action'<>'notify') OR p->>'lifecycle' NOT IN('active','trashed')
 OR p->>'at' !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' OR NOT metis.valid_record_date(p->>'startDate')
 OR char_length(p->>'timeZone')>100 OR NOT EXISTS(SELECT 1 FROM pg_timezone_names WHERE name=p->>'timeZone') THEN RETURN false;END IF;
 IF p->'projectId'<>'null'::jsonb AND (jsonb_typeof(p->'projectId')<>'string' OR p->>'projectId'!~'^[a-f0-9]{32}$' OR p->>'projectId'='00000000000000000000000000000000') THEN RETURN false;END IF;
 IF jsonb_typeof(p->'weekdays') IS DISTINCT FROM 'array' OR jsonb_array_length(p->'weekdays') NOT BETWEEN 1 AND 7 THEN RETURN false;END IF;
 FOR v IN SELECT value FROM jsonb_array_elements(p->'weekdays') LOOP
  IF jsonb_typeof(v)<>'number' THEN RETURN false;END IF;n:=(v#>>'{}')::numeric;
  IF n<>trunc(n) OR n NOT BETWEEN 1 AND 7 OR n::integer=ANY(seen) THEN RETURN false;END IF;seen:=array_append(seen,n::integer);
 END LOOP;RETURN true;
EXCEPTION WHEN invalid_text_representation OR numeric_value_out_of_range THEN RETURN false;
END; $$;
ALTER FUNCTION metis.valid_domain_payload(text,jsonb) RENAME TO valid_domain_payload_v16;
CREATE FUNCTION metis.valid_domain_payload(kind text,p jsonb) RETURNS boolean LANGUAGE sql STABLE SET search_path=pg_catalog AS $$
 SELECT CASE WHEN kind='automation' THEN coalesce(metis.valid_automation_payload(p),false) ELSE metis.valid_domain_payload_v16(kind,p) END
$$;
ALTER TABLE metis.domain_records DROP CONSTRAINT domain_records_check;
ALTER TABLE metis.domain_records ADD CONSTRAINT domain_records_check CHECK(metis.valid_domain_payload(kind,payload));
ALTER TABLE metis.domain_records DROP CONSTRAINT domain_records_kind_check;
ALTER TABLE metis.domain_records ADD CONSTRAINT domain_records_kind_check CHECK(kind IN('goal','event','finance','budget','practice','checkin','account','transfer','installment','file','folder','automation'));
ALTER TABLE metis.changes DROP CONSTRAINT changes_entity_check;
ALTER TABLE metis.changes ADD CONSTRAINT changes_entity_check CHECK(entity IN('task','note','project','goal','event','finance','budget','practice','checkin','account','transfer','installment','file','folder','automation'));
CREATE OR REPLACE FUNCTION metis.apply_domain_write(p_user uuid,p_operation uuid,p_id uuid,p_kind text,p_action text,p_expected bigint,p_payload jsonb)
RETURNS TABLE(outcome text,applied_revision bigint)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE claims jsonb:=coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb;
 req jsonb; receipt metis.domain_operations%ROWTYPE; current_entry metis.domain_records%ROWTYPE; rev bigint; stamp timestamptz; merged jsonb; ref record; entry_found boolean; source_entry metis.domain_records%ROWTYPE; target text; parent text; visited text[];
BEGIN
 IF session_user<>'metis_writer' OR p_user IS NULL OR p_user IS DISTINCT FROM (claims->>'sub')::uuid
 OR (claims->>'role') IS DISTINCT FROM 'authenticated' OR (claims->>'is_anonymous') IS DISTINCT FROM 'false'
 OR p_operation IS NULL OR p_operation='00000000-0000-0000-0000-000000000000'
 OR p_id IS NULL OR p_id='00000000-0000-0000-0000-000000000000'
 OR p_kind IS NULL OR p_kind NOT IN ('goal','event','finance','budget','practice','checkin','account','transfer','installment','file','folder','automation') OR p_action IS NULL OR p_action NOT IN ('create','update','delete')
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
 IF p_kind='finance' AND p_action='update' AND NOT p_payload ? 'book' AND current_entry.payload ? 'book' THEN merged:=merged||jsonb_build_object('book',current_entry.payload->'book'); END IF;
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

 IF p_kind='automation' AND p_action='create' AND (SELECT count(*) FROM metis.domain_records WHERE user_id=p_user AND kind='automation')>=500 THEN RETURN QUERY SELECT 'invalid'::text,NULL::bigint; RETURN; END IF;
 IF p_kind='automation' AND p_action<>'delete' AND merged->>'projectId' IS NOT NULL AND NOT EXISTS(SELECT 1 FROM metis.workspace_entries WHERE user_id=p_user AND id=(merged->>'projectId')::uuid AND kind='project' AND deleted_at IS NULL) THEN RETURN QUERY SELECT 'invalid'::text,NULL::bigint; RETURN; END IF;
 IF p_kind='file' AND entry_found AND (current_entry.payload->'bytes' IS DISTINCT FROM merged->'bytes' OR current_entry.payload->'sha256' IS DISTINCT FROM merged->'sha256' OR current_entry.payload->'chunks' IS DISTINCT FROM merged->'chunks') THEN RETURN QUERY SELECT 'invalid'::text,NULL::bigint; RETURN; END IF;
 IF p_kind IN ('file','folder') AND p_action<>'delete' THEN
  target:=CASE WHEN p_kind='file' THEN merged->>'folderId' ELSE merged->>'parentId' END;
  IF target IS NOT NULL THEN
   SELECT * INTO source_entry FROM metis.domain_records WHERE user_id=p_user AND id=target::uuid AND kind='folder' AND deleted_at IS NULL;
   IF NOT FOUND OR (source_entry.payload->>'lifecycle'='trashed' AND target IS DISTINCT FROM CASE WHEN p_kind='file' THEN current_entry.payload->>'folderId' ELSE current_entry.payload->>'parentId' END) THEN RETURN QUERY SELECT 'invalid'::text,NULL::bigint; RETURN; END IF;
  END IF;
  IF p_kind='file' AND merged->>'noteId' IS NOT NULL AND NOT EXISTS(SELECT 1 FROM metis.workspace_entries WHERE user_id=p_user AND id=(merged->>'noteId')::uuid AND kind='note' AND deleted_at IS NULL) THEN RETURN QUERY SELECT 'invalid'::text,NULL::bigint; RETURN; END IF;
  IF p_kind='folder' THEN
   parent:=target;visited:=ARRAY[replace(p_id::text,'-','')];
   WHILE parent IS NOT NULL LOOP
    IF parent=ANY(visited) OR cardinality(visited)>32 THEN RETURN QUERY SELECT 'invalid'::text,NULL::bigint; RETURN; END IF;
    visited:=array_append(visited,parent);
    SELECT payload->>'parentId' INTO parent FROM metis.domain_records WHERE user_id=p_user AND id=parent::uuid AND kind='folder' AND deleted_at IS NULL;
   END LOOP;
  END IF;
 END IF;
 IF p_kind='account' AND entry_found AND (current_entry.payload->>'kind'='credit' OR merged->>'kind'='credit') AND
 (current_entry.payload->>'kind' IS DISTINCT FROM merged->>'kind' OR current_entry.payload->'card'->'closingDay' IS DISTINCT FROM merged->'card'->'closingDay' OR current_entry.payload->'card'->'dueDays' IS DISTINCT FROM merged->'card'->'dueDays') THEN RETURN QUERY SELECT 'invalid'::text,NULL::bigint; RETURN; END IF;
 -- Financial records use whole-record revision conflicts; never mix transfer legs.
 IF p_kind IN ('account','transfer','installment','file','folder','automation') AND p_action='delete' THEN RETURN QUERY SELECT 'invalid'::text,NULL::bigint; RETURN; END IF;
 IF p_kind IN ('finance','transfer','installment') AND p_action<>'delete' THEN
  IF entry_found AND merged IS DISTINCT FROM current_entry.payload AND (p_kind IN ('transfer','installment') OR p_payload ? 'book')
   AND btrim(coalesce(CASE WHEN p_kind='finance' THEN merged->'book'->>'reason' ELSE merged->>'reason' END,''))='' THEN RETURN QUERY SELECT 'invalid'::text,NULL::bigint; RETURN; END IF;
  FOR ref IN SELECT account_id FROM metis.money_refs(p_kind,merged) LOOP
   SELECT * INTO source_entry FROM metis.domain_records WHERE user_id=p_user AND id=ref.account_id::uuid AND kind='account' AND deleted_at IS NULL;
   IF p_kind='installment' AND source_entry.payload->>'kind' IS DISTINCT FROM 'credit' THEN RETURN QUERY SELECT 'invalid'::text,NULL::bigint; RETURN; END IF;
   IF NOT FOUND THEN RETURN QUERY SELECT 'invalid'::text,NULL::bigint; RETURN; END IF;
   IF source_entry.payload->>'archived'='true' AND NOT EXISTS(SELECT 1 FROM metis.money_refs(p_kind,current_entry.payload) x WHERE x.account_id=ref.account_id) THEN RETURN QUERY SELECT 'invalid'::text,NULL::bigint; RETURN; END IF;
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
REVOKE ALL ON FUNCTION metis.valid_automation_payload(jsonb),metis.valid_domain_payload(text,jsonb),metis.valid_domain_payload_v16(text,jsonb) FROM PUBLIC,anon,authenticated,service_role,metis_reader,metis_writer;
INSERT INTO metis.schema_migrations(version,name) VALUES(17,'automations');
COMMIT;
