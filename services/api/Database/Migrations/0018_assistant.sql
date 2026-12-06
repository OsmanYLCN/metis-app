-- Package 7 part 2. Apply once after 0017. No keys or placeholders.
BEGIN;
CREATE FUNCTION metis.assistant_text(p jsonb,n integer,required boolean DEFAULT false) RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path=pg_catalog AS $$
 SELECT coalesce(jsonb_typeof(p)='string' AND char_length(p#>>'{}')<=n AND (NOT required OR btrim(p#>>'{}',E' \t\n\r')<>''),false)
$$;
CREATE FUNCTION metis.assistant_fields(p jsonb,fields text[]) RETURNS boolean LANGUAGE plpgsql IMMUTABLE SET search_path=pg_catalog AS $$
BEGIN RETURN jsonb_typeof(p)='object' AND p ?& fields AND (SELECT count(*) FROM jsonb_object_keys(p))=cardinality(fields);EXCEPTION WHEN others THEN RETURN false;END;
$$;
CREATE FUNCTION metis.assistant_id(p jsonb) RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path=pg_catalog AS $$
 SELECT coalesce(jsonb_typeof(p)='string' AND (p#>>'{}')~'^[a-f0-9]{32}$' AND (p#>>'{}')<>'00000000000000000000000000000000',false)
$$;
CREATE FUNCTION metis.valid_assistant_payload(p jsonb) RETURNS boolean LANGUAGE plpgsql STABLE SET search_path=pg_catalog AS $$
DECLARE t jsonb;c jsonb;h jsonb;a jsonb;f text;ids text[]:=ARRAY[]::text[];done text[]:=ARRAY[]::text[];actions text[]:=ARRAY[]::text[];key text;stamp timestamptz;n numeric;
BEGIN
 IF NOT metis.assistant_fields(p,ARRAY['title','archived','turns','actions']) OR NOT metis.assistant_text(p->'title',120,true) OR jsonb_typeof(p->'archived')<>'boolean' OR jsonb_typeof(p->'turns')<>'array' OR jsonb_typeof(p->'actions')<>'array' OR jsonb_array_length(p->'turns')>50 OR jsonb_array_length(p->'actions')>100 OR octet_length(p::text)>2097152 THEN RETURN false;END IF;
 FOR t IN SELECT value FROM jsonb_array_elements(p->'turns') LOOP
  IF NOT metis.assistant_fields(t,ARRAY['id','day','prompt','context','history','provider','state','reply','model','inputTokens','outputTokens','truncated','at']) OR NOT metis.assistant_id(t->'id') OR t->>'id'=ANY(ids) OR NOT metis.valid_record_date(t->>'day') OR NOT metis.assistant_text(t->'prompt',4000,true) OR jsonb_typeof(t->'context')<>'array' OR jsonb_array_length(t->'context')>5 OR jsonb_typeof(t->'history')<>'array' OR jsonb_array_length(t->'history')>6 OR t->>'provider' NOT IN('demo','openai') OR t->>'state' NOT IN('pending','done') OR NOT metis.assistant_text(t->'reply',6000) OR NOT metis.assistant_text(t->'model',100) OR jsonb_typeof(t->'truncated')<>'boolean' OR NOT metis.assistant_text(t->'at',100,true) THEN RETURN false;END IF;
  FOREACH f IN ARRAY ARRAY['day','provider','state'] LOOP IF jsonb_typeof(t->f)<>'string' THEN RETURN false;END IF;END LOOP;
  stamp:=(t->>'at')::timestamptz;IF NOT isfinite(stamp) THEN RETURN false;END IF;
  FOREACH f IN ARRAY ARRAY['inputTokens','outputTokens'] LOOP IF jsonb_typeof(t->f)<>'number' THEN RETURN false;END IF;n:=(t->>f)::numeric;IF n<>trunc(n) OR n NOT BETWEEN 0 AND 1000000 THEN RETURN false;END IF;END LOOP;
  ids:=array_append(ids,t->>'id');IF t->>'state'='done' THEN IF NOT metis.assistant_text(t->'reply',6000,true) THEN RETURN false;END IF;done:=array_append(done,t->>'id');END IF;
  FOR c IN SELECT value FROM jsonb_array_elements(t->'context') LOOP
   IF NOT metis.assistant_fields(c,ARRAY['kind','id','title','text']) OR jsonb_typeof(c->'kind')<>'string' OR c->>'kind' NOT IN('task','note','project','goal','event') OR NOT metis.assistant_id(c->'id') OR NOT metis.assistant_text(c->'title',200,true) OR NOT metis.assistant_text(c->'text',3000) THEN RETURN false;END IF;
  END LOOP;
  FOR h IN SELECT value FROM jsonb_array_elements(t->'history') LOOP
   IF NOT metis.assistant_fields(h,ARRAY['role','content']) OR jsonb_typeof(h->'role')<>'string' OR h->>'role' NOT IN('user','assistant') OR NOT metis.assistant_text(h->'content',6000,true) THEN RETURN false;END IF;
  END LOOP;
 END LOOP;
 FOR a IN SELECT value FROM jsonb_array_elements(p->'actions') LOOP
  IF NOT metis.assistant_fields(a,ARRAY['turnId','kind','targetId','title','body','at']) OR NOT metis.assistant_id(a->'turnId') OR NOT ((a->>'turnId')=ANY(done)) OR jsonb_typeof(a->'kind')<>'string' OR a->>'kind' NOT IN('task','note') OR NOT metis.assistant_id(a->'targetId') OR NOT metis.assistant_text(a->'title',200,true) OR a->>'title'<>btrim(a->>'title') OR a->>'title'~'[[:cntrl:]]' OR NOT metis.assistant_text(a->'body',6000) OR translate(a->>'body',E'\n\r\t','')~'[[:cntrl:]]' OR NOT metis.assistant_text(a->'at',100,true) THEN RETURN false;END IF;
  stamp:=(a->>'at')::timestamptz;IF NOT isfinite(stamp) THEN RETURN false;END IF;
  key:=(a->>'turnId')||':'||(a->>'kind');IF key=ANY(actions) THEN RETURN false;END IF;actions:=array_append(actions,key);
 END LOOP;RETURN true;
EXCEPTION WHEN others THEN RETURN false;
END; $$;
ALTER FUNCTION metis.valid_domain_payload(text,jsonb) RENAME TO valid_domain_payload_v17;
CREATE FUNCTION metis.valid_domain_payload(kind text,p jsonb) RETURNS boolean LANGUAGE sql STABLE SET search_path=pg_catalog AS $$
 SELECT CASE WHEN kind='assistant' THEN coalesce(metis.valid_assistant_payload(p),false) ELSE metis.valid_domain_payload_v17(kind,p) END
$$;
ALTER TABLE metis.domain_records DROP CONSTRAINT domain_records_check;
ALTER TABLE metis.domain_records ADD CONSTRAINT domain_records_check CHECK(metis.valid_domain_payload(kind,payload));
ALTER TABLE metis.domain_records DROP CONSTRAINT domain_records_kind_check;
ALTER TABLE metis.domain_records ADD CONSTRAINT domain_records_kind_check CHECK(kind IN('goal','event','finance','budget','practice','checkin','account','transfer','installment','file','folder','automation','assistant'));
ALTER TABLE metis.changes DROP CONSTRAINT changes_entity_check;
ALTER TABLE metis.changes ADD CONSTRAINT changes_entity_check CHECK(entity IN('task','note','project','goal','event','finance','budget','practice','checkin','account','transfer','installment','file','folder','automation','assistant'));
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
 OR p_kind IS NULL OR p_kind NOT IN ('goal','event','finance','budget','practice','checkin','account','transfer','installment','file','folder','automation','assistant') OR p_action IS NULL OR p_action NOT IN ('create','update','delete')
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

 IF p_kind='assistant' AND p_action='create' AND (SELECT count(*) FROM metis.domain_records WHERE user_id=p_user AND kind='assistant')>=200 THEN RETURN QUERY SELECT 'invalid'::text,NULL::bigint; RETURN; END IF;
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
 IF p_kind IN ('account','transfer','installment','file','folder','automation','assistant') AND p_action='delete' THEN RETURN QUERY SELECT 'invalid'::text,NULL::bigint; RETURN; END IF;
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
REVOKE ALL ON FUNCTION metis.assistant_text(jsonb,integer,boolean),metis.assistant_fields(jsonb,text[]),metis.assistant_id(jsonb),metis.valid_assistant_payload(jsonb),metis.valid_domain_payload(text,jsonb),metis.valid_domain_payload_v17(text,jsonb) FROM PUBLIC,anon,authenticated,service_role,metis_reader,metis_writer;
INSERT INTO metis.schema_migrations(version,name) VALUES(18,'assistant');
COMMIT;
