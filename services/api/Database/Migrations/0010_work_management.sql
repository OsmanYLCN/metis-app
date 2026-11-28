-- Package 2. Run once after 0009; existing data is preserved. No uploads.
BEGIN;
ALTER TABLE metis.tasks ADD COLUMN work jsonb NOT NULL DEFAULT '{"description":"","stage":"todo","parentId":null,"dependencies":[],"labels":[],"fields":[],"milestones":[],"links":[],"lifecycle":"active","estimateMinutes":0}'::jsonb;
ALTER TABLE metis.workspace_entries ADD COLUMN work jsonb NOT NULL DEFAULT '{"description":"","stage":"todo","parentId":null,"dependencies":[],"labels":[],"fields":[],"milestones":[],"links":[],"lifecycle":"active","estimateMinutes":0}'::jsonb;

CREATE FUNCTION metis.valid_work(p jsonb,k text) RETURNS boolean
LANGUAGE plpgsql IMMUTABLE SET search_path=pg_catalog AS $$
DECLARE v jsonb; n numeric;
BEGIN
 IF p IS NULL OR octet_length(p::text)>32768 OR jsonb_typeof(p)<>'object' OR k NOT IN ('task','project') THEN RETURN false; END IF;
 IF NOT(p ?& ARRAY['description','stage','parentId','dependencies','labels','fields','milestones','links','lifecycle','estimateMinutes']) OR (SELECT count(*) FROM jsonb_object_keys(p))<>10 THEN RETURN false; END IF;
 IF jsonb_typeof(p->'description')<>'string' OR char_length(p->>'description')>10000 OR translate(p->>'description',E'\n\r\t','')~'[[:cntrl:]]'
 OR jsonb_typeof(p->'stage') IS DISTINCT FROM 'string' OR jsonb_typeof(p->'lifecycle') IS DISTINCT FROM 'string' OR p->>'stage' NOT IN ('todo','doing','blocked') OR p->>'lifecycle' NOT IN ('active','archived','trashed')
 OR jsonb_typeof(p->'estimateMinutes')<>'number' THEN RETURN false; END IF;
 n:=(p->>'estimateMinutes')::numeric; IF n<0 OR n>525600 OR n<>trunc(n) THEN RETURN false; END IF;
 IF NOT(p->'parentId'='null'::jsonb OR (jsonb_typeof(p->'parentId')='string' AND p->>'parentId'~'^[0-9a-f]{32}$' AND p->>'parentId'<>'00000000000000000000000000000000')) THEN RETURN false; END IF;
 IF jsonb_typeof(p->'dependencies')<>'array' OR jsonb_typeof(p->'labels')<>'array' OR jsonb_typeof(p->'fields')<>'array' OR jsonb_typeof(p->'milestones')<>'array' OR jsonb_typeof(p->'links')<>'array' THEN RETURN false; END IF;
 IF jsonb_array_length(p->'dependencies')>50 OR jsonb_array_length(p->'labels')>20 OR jsonb_array_length(p->'fields')>30 OR jsonb_array_length(p->'milestones')>50 OR jsonb_array_length(p->'links')>50 THEN RETURN false; END IF;
 IF k='project' AND (p->'parentId'<>'null'::jsonb OR p->'dependencies'<>'[]'::jsonb OR p->>'stage'<>'todo') OR k='task' AND p->'milestones'<>'[]'::jsonb THEN RETURN false; END IF;
 IF (SELECT count(*)<>count(DISTINCT value) FROM jsonb_array_elements(p->'dependencies')) OR (SELECT count(*)<>count(DISTINCT lower(value)) FROM jsonb_array_elements_text(p->'labels')) OR (SELECT count(*)<>count(DISTINCT value->>'id') OR count(*)<>count(DISTINCT lower(value->>'label')) FROM jsonb_array_elements(p->'fields')) OR (SELECT count(*)<>count(DISTINCT value->>'id') FROM jsonb_array_elements(p->'milestones')) OR (SELECT count(*)<>count(DISTINCT value) FROM jsonb_array_elements(p->'links')) THEN RETURN false; END IF;
 FOR v IN SELECT value FROM jsonb_array_elements(p->'dependencies') LOOP
 IF jsonb_typeof(v)<>'string' OR v#>>'{}' !~ '^[0-9a-f]{32}$' OR v#>>'{}'='00000000000000000000000000000000' THEN RETURN false; END IF; END LOOP;
 FOR v IN SELECT value FROM jsonb_array_elements(p->'labels') LOOP
 IF jsonb_typeof(v)<>'string' OR char_length(v#>>'{}') NOT BETWEEN 1 AND 40 OR v#>>'{}'<>btrim(v#>>'{}') OR v#>>'{}'~'[[:cntrl:]]' THEN RETURN false; END IF; END LOOP;
 FOR v IN SELECT value FROM jsonb_array_elements(p->'fields') LOOP
 IF jsonb_typeof(v)<>'object' THEN RETURN false; END IF;
 IF NOT(v ?& ARRAY['id','label','kind','value']) OR (SELECT count(*) FROM jsonb_object_keys(v))<>4 OR v->>'id' !~ '^[0-9a-f]{32}$' OR v->>'id'='00000000000000000000000000000000' OR jsonb_typeof(v->'id')<>'string' OR jsonb_typeof(v->'label')<>'string' OR (char_length(v->>'label') NOT BETWEEN 1 AND 60 OR btrim(v->>'label')='') OR v->>'label'~'[[:cntrl:]]' OR jsonb_typeof(v->'value')<>'string' OR char_length(v->>'value')>500 OR v->>'value'~'[[:cntrl:]]' OR jsonb_typeof(v->'kind') IS DISTINCT FROM 'string' OR v->>'kind' NOT IN ('text','number','date','checkbox') THEN RETURN false; END IF;
 IF v->>'kind'='date' AND v->>'value'<>'' AND NOT metis.valid_record_date(v->>'value') THEN RETURN false; END IF;
 IF v->>'kind'='checkbox' AND v->>'value' NOT IN ('true','false') THEN RETURN false; END IF;
 IF v->>'kind'='number' AND v->>'value'<>'' THEN
  IF v->>'value' !~ '^[+-]?([0-9]+(\.[0-9]*)?|\.[0-9]+)([eE][+-]?[0-9]+)?$' THEN RETURN false; END IF;
  IF abs((v->>'value')::numeric)>1e15 THEN RETURN false; END IF;
 END IF; END LOOP;
 FOR v IN SELECT value FROM jsonb_array_elements(p->'milestones') LOOP
 IF jsonb_typeof(v)<>'object' THEN RETURN false; END IF;
 IF NOT(v ?& ARRAY['id','title','dueDate','completed']) OR (SELECT count(*) FROM jsonb_object_keys(v))<>4 OR jsonb_typeof(v->'id')<>'string' OR v->>'id' !~ '^[0-9a-f]{32}$' OR v->>'id'='00000000000000000000000000000000' OR jsonb_typeof(v->'title')<>'string' OR (char_length(v->>'title') NOT BETWEEN 1 AND 200 OR btrim(v->>'title')='') OR v->>'title'~'[[:cntrl:]]' OR jsonb_typeof(v->'completed')<>'boolean' OR NOT(v->'dueDate'='null'::jsonb OR (jsonb_typeof(v->'dueDate')='string' AND metis.valid_record_date(v->>'dueDate'))) THEN RETURN false; END IF; END LOOP;
 FOR v IN SELECT value FROM jsonb_array_elements(p->'links') LOOP
 IF jsonb_typeof(v)<>'object' THEN RETURN false; END IF;
 IF NOT(v ?& ARRAY['id','kind']) OR (SELECT count(*) FROM jsonb_object_keys(v))<>2 OR jsonb_typeof(v->'id')<>'string' OR v->>'id' !~ '^[0-9a-f]{32}$' OR v->>'id'='00000000000000000000000000000000' OR jsonb_typeof(v->'kind') IS DISTINCT FROM 'string' OR v->>'kind' NOT IN ('task','project','note','goal','event','finance') THEN RETURN false; END IF; END LOOP;
 RETURN true;
EXCEPTION WHEN invalid_text_representation OR numeric_value_out_of_range THEN RETURN false;
END; $$;
REVOKE ALL ON FUNCTION metis.valid_work(jsonb,text) FROM PUBLIC,anon,authenticated,service_role,metis_reader,metis_writer;

-- Caller holds the same account advisory lock as planning/project writes.
CREATE FUNCTION metis.valid_work_refs(u uuid,k text,i uuid,p jsonb) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE v jsonb; target uuid; relation text;
BEGIN
 FOR v IN SELECT jsonb_build_object('kind','task','id',value) FROM jsonb_array_elements_text(p->'dependencies')
 UNION ALL SELECT jsonb_build_object('kind','task','id',p->>'parentId') WHERE p->'parentId'<>'null'::jsonb
 UNION ALL SELECT value FROM jsonb_array_elements(p->'links') LOOP
 target:=(v->>'id')::uuid; relation:=v->>'kind';
 IF relation=k AND target=i THEN RETURN false; END IF;
 IF relation='task' THEN
  IF NOT EXISTS(SELECT 1 FROM metis.tasks WHERE user_id=u AND id=target AND deleted_at IS NULL) THEN RETURN false; END IF;
 ELSIF relation IN ('project','note') THEN
  IF NOT EXISTS(SELECT 1 FROM metis.workspace_entries WHERE user_id=u AND id=target AND kind=relation AND deleted_at IS NULL) THEN RETURN false; END IF;
 ELSE
  IF NOT EXISTS(SELECT 1 FROM metis.domain_records WHERE user_id=u AND id=target AND kind=relation AND deleted_at IS NULL) THEN RETURN false; END IF;
 END IF; END LOOP;
 IF k='task' THEN
  IF EXISTS(WITH RECURSIVE chain(id) AS (
   SELECT (p->>'parentId')::uuid WHERE p->'parentId'<>'null'::jsonb
   UNION SELECT (t.work->>'parentId')::uuid FROM metis.tasks t JOIN chain c ON t.id=c.id WHERE t.user_id=u AND t.work->'parentId'<>'null'::jsonb
  ) SELECT 1 FROM chain WHERE id=i) THEN RETURN false; END IF;
  IF EXISTS(WITH RECURSIVE chain(id) AS (
   SELECT value::uuid FROM jsonb_array_elements_text(p->'dependencies')
   UNION SELECT d.value::uuid FROM metis.tasks t JOIN chain c ON t.id=c.id CROSS JOIN LATERAL jsonb_array_elements_text(t.work->'dependencies') d WHERE t.user_id=u
  ) SELECT 1 FROM chain WHERE id=i) THEN RETURN false; END IF;
 END IF;
 RETURN true;
END; $$;
REVOKE ALL ON FUNCTION metis.valid_work_refs(uuid,text,uuid,jsonb) FROM PUBLIC,anon,authenticated,service_role,metis_reader,metis_writer;
CREATE OR REPLACE FUNCTION metis.apply_task_plan(p_user uuid,p_operation uuid,p_id uuid,p_kind text,p_action text,p_expected bigint,p_payload jsonb)
RETURNS TABLE(outcome text,applied_revision bigint)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE claims jsonb:=coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb;
 req jsonb; receipt metis.task_plan_operations%ROWTYPE; task metis.tasks%ROWTYPE; project uuid; rev bigint;
BEGIN
 IF session_user<>'metis_writer' OR p_user IS NULL OR p_user IS DISTINCT FROM (claims->>'sub')::uuid
 OR (claims->>'role') IS DISTINCT FROM 'authenticated' OR (claims->>'is_anonymous') IS DISTINCT FROM 'false'
 OR p_operation IS NULL OR p_operation='00000000-0000-0000-0000-000000000000'
 OR p_id IS NULL OR p_id='00000000-0000-0000-0000-000000000000'
 OR p_kind IS DISTINCT FROM 'taskPlan' OR p_action IS DISTINCT FROM 'update' OR p_expected IS NULL OR p_expected<1
 OR p_payload IS NULL OR jsonb_typeof(p_payload)<>'object' THEN RETURN QUERY SELECT 'invalid'::text,NULL::bigint; RETURN; END IF;
 IF NOT (p_payload ?& ARRAY['projectId','dueDate','priority']) OR (SELECT count(*) FROM jsonb_object_keys(p_payload-'work'))<>3 OR (p_payload ? 'work' AND NOT metis.valid_work(p_payload->'work','task'))
 OR jsonb_typeof(p_payload->'priority') IS DISTINCT FROM 'number'
 OR NOT ((p_payload->>'priority')::numeric BETWEEN 0 AND 3 AND (p_payload->>'priority')::numeric=trunc((p_payload->>'priority')::numeric))
 OR NOT (p_payload->'dueDate'='null'::jsonb OR (jsonb_typeof(p_payload->'dueDate')='string' AND metis.valid_record_date(p_payload->>'dueDate')))
 OR NOT (p_payload->'projectId'='null'::jsonb OR (jsonb_typeof(p_payload->'projectId')='string' AND p_payload->>'projectId' ~ '^[0-9a-f]{32}$'
 AND p_payload->>'projectId'<>'00000000000000000000000000000000')) THEN RETURN QUERY SELECT 'invalid'::text,NULL::bigint; RETURN; END IF;
 project:=(p_payload->>'projectId')::uuid;
 req:=jsonb_build_object('id',p_id,'expectedRevision',p_expected,'payload',p_payload);
 -- Same lock as project edits/deletion: project validation cannot race with detach.
 PERFORM pg_advisory_xact_lock(hashtextextended('workspace:'||p_user::text,0));
 SELECT * INTO receipt FROM metis.task_plan_operations WHERE user_id=p_user AND operation_id=p_operation;
 IF FOUND THEN RETURN QUERY SELECT CASE WHEN receipt.request=req THEN 'replay' ELSE 'operation_conflict' END,
 CASE WHEN receipt.request=req THEN receipt.applied_revision ELSE NULL END; RETURN; END IF;
 IF project IS NOT NULL AND NOT EXISTS(SELECT 1 FROM metis.workspace_entries
 WHERE user_id=p_user AND id=project AND kind='project' AND deleted_at IS NULL) THEN RETURN QUERY SELECT 'project_not_found'::text,NULL::bigint; RETURN; END IF;
 SELECT * INTO task FROM metis.tasks WHERE user_id=p_user AND id=p_id FOR UPDATE;
 IF NOT FOUND OR task.deleted_at IS NOT NULL THEN RETURN QUERY SELECT 'not_found'::text,NULL::bigint; RETURN; END IF;
 IF task.revision<>p_expected OR p_expected=9223372036854775807 THEN RETURN QUERY SELECT 'conflict'::text,NULL::bigint; RETURN; END IF;
 IF p_payload ? 'work' AND NOT metis.valid_work_refs(p_user,'task',p_id,p_payload->'work') THEN RETURN QUERY SELECT 'invalid'::text,NULL::bigint; RETURN; END IF;
 UPDATE metis.tasks SET project_id=project,due_date=(p_payload->>'dueDate')::date,priority=(p_payload->>'priority')::numeric::smallint,work=coalesce(p_payload->'work',work)
 WHERE user_id=p_user AND id=p_id RETURNING revision INTO rev;
 INSERT INTO metis.task_plan_operations VALUES(p_user,p_operation,req,rev);
 RETURN QUERY SELECT 'applied'::text,rev;
END; $$;
REVOKE ALL ON FUNCTION metis.apply_task_plan(uuid,uuid,uuid,text,text,bigint,jsonb) FROM PUBLIC,anon,authenticated,service_role,metis_reader;
GRANT EXECUTE ON FUNCTION metis.apply_task_plan(uuid,uuid,uuid,text,text,bigint,jsonb) TO metis_writer;

CREATE OR REPLACE FUNCTION metis.apply_workspace_write(p_user uuid,p_operation uuid,p_id uuid,p_kind text,p_action text,p_expected bigint,p_payload jsonb)
RETURNS TABLE(outcome text,applied_revision bigint)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE claims jsonb:=coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb;
 req jsonb; receipt metis.workspace_operations%ROWTYPE; current_entry metis.workspace_entries%ROWTYPE; rev bigint; stamp timestamptz;
BEGIN
 IF session_user<>'metis_writer' OR p_user IS NULL OR p_user IS DISTINCT FROM (claims->>'sub')::uuid
 OR (claims->>'role') IS DISTINCT FROM 'authenticated' OR (claims->>'is_anonymous') IS DISTINCT FROM 'false'
 OR p_operation IS NULL OR p_operation='00000000-0000-0000-0000-000000000000'
 OR p_id IS NULL OR p_id='00000000-0000-0000-0000-000000000000'
 OR p_kind IS NULL OR p_kind NOT IN ('note','project') OR p_action IS NULL OR p_action NOT IN ('create','update','delete')
 OR p_expected IS NULL OR (p_action='create' AND p_expected<>0) OR (p_action<>'create' AND p_expected<1)
 OR p_payload IS NULL OR jsonb_typeof(p_payload)<>'object' THEN
 RETURN QUERY SELECT 'invalid'::text,NULL::bigint; RETURN; END IF;
 IF p_action='delete' THEN
  IF p_payload<>'{}'::jsonb THEN RETURN QUERY SELECT 'invalid'::text,NULL::bigint; RETURN; END IF;
 ELSE
  IF (SELECT count(*) FROM jsonb_object_keys(p_payload-'work'))<>4 OR (p_payload ? 'work' AND (p_kind<>'project' OR NOT metis.valid_work(p_payload->'work','project')))
  OR jsonb_typeof(p_payload->'title') IS DISTINCT FROM 'string' OR jsonb_typeof(p_payload->'body') IS DISTINCT FROM 'string'
  OR jsonb_typeof(p_payload->'state') IS DISTINCT FROM 'string' OR jsonb_typeof(p_payload->'pinned') IS DISTINCT FROM 'boolean'
  OR char_length(p_payload->>'title') NOT BETWEEN 1 AND 200 OR (p_payload->>'title')<>btrim(p_payload->>'title')
  OR (p_payload->>'title')~'[[:cntrl:]]' OR char_length(p_payload->>'body')>20000
  OR translate(p_payload->>'body',E'\n\r\t','')~'[[:cntrl:]]'
  OR NOT ((p_kind='note' AND p_payload->>'state'='active') OR
    (p_kind='project' AND p_payload->>'pinned'='false' AND p_payload->>'state' IN ('active','paused','done'))) THEN
   RETURN QUERY SELECT 'invalid'::text,NULL::bigint; RETURN;
  END IF;
 END IF;
 req:=jsonb_build_object('id',p_id,'kind',p_kind,'action',p_action,'expectedRevision',p_expected,'payload',p_payload);
 -- Account lock also serializes concurrent creates on previously absent IDs.
 PERFORM pg_advisory_xact_lock(hashtextextended('workspace:'||p_user::text,0));
 SELECT * INTO receipt FROM metis.workspace_operations WHERE user_id=p_user AND operation_id=p_operation;
 IF FOUND THEN RETURN QUERY SELECT CASE WHEN receipt.request=req THEN 'replay' ELSE 'operation_conflict' END,
 CASE WHEN receipt.request=req THEN receipt.applied_revision ELSE NULL END; RETURN; END IF;
 IF p_payload ? 'work' AND NOT metis.valid_work_refs(p_user,p_kind,p_id,p_payload->'work') THEN RETURN QUERY SELECT 'invalid'::text,NULL::bigint; RETURN; END IF;
 SELECT * INTO current_entry FROM metis.workspace_entries WHERE user_id=p_user AND id=p_id FOR UPDATE;
 IF p_action='create' THEN
  IF FOUND THEN RETURN QUERY SELECT 'conflict'::text,NULL::bigint; RETURN; END IF;
  INSERT INTO metis.workspace_entries(user_id,id,kind,title,body,state,pinned,work)
  VALUES(p_user,p_id,p_kind,p_payload->>'title',p_payload->>'body',p_payload->>'state',(p_payload->>'pinned')::boolean,coalesce(p_payload->'work','{"description":"","stage":"todo","parentId":null,"dependencies":[],"labels":[],"fields":[],"milestones":[],"links":[],"lifecycle":"active","estimateMinutes":0}'::jsonb))
  RETURNING revision INTO rev;
 ELSE
  IF NOT FOUND OR current_entry.kind<>p_kind OR current_entry.deleted_at IS NOT NULL THEN RETURN QUERY SELECT 'not_found'::text,NULL::bigint; RETURN; END IF;
  IF current_entry.revision<>p_expected OR p_expected=9223372036854775807 THEN RETURN QUERY SELECT 'conflict'::text,NULL::bigint; RETURN; END IF;
  stamp:=greatest(clock_timestamp(),current_entry.updated_at);
  UPDATE metis.workspace_entries SET
   title=CASE WHEN p_action='delete' THEN title ELSE p_payload->>'title' END,
   body=CASE WHEN p_action='delete' THEN body ELSE p_payload->>'body' END,
   state=CASE WHEN p_action='delete' THEN state ELSE p_payload->>'state' END,
   pinned=CASE WHEN p_action='delete' THEN pinned ELSE (p_payload->>'pinned')::boolean END,
   work=coalesce(p_payload->'work',work),
   revision=revision+1,updated_at=stamp,deleted_at=CASE WHEN p_action='delete' THEN stamp ELSE NULL END
  WHERE user_id=p_user AND id=p_id RETURNING revision INTO rev;
 END IF;
 INSERT INTO metis.workspace_operations VALUES(p_user,p_operation,req,rev);
 RETURN QUERY SELECT 'applied'::text,rev;
END; $$;
REVOKE ALL ON FUNCTION metis.apply_workspace_write(uuid,uuid,uuid,text,text,bigint,jsonb) FROM PUBLIC,anon,authenticated,service_role,metis_reader;
GRANT EXECUTE ON FUNCTION metis.apply_workspace_write(uuid,uuid,uuid,text,text,bigint,jsonb) TO metis_writer;
CREATE OR REPLACE FUNCTION metis.capture_workspace_change() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE pos bigint;
BEGIN
 INSERT INTO metis.change_heads(user_id,position) VALUES(NEW.user_id,1)
 ON CONFLICT(user_id) DO UPDATE SET position=metis.change_heads.position+1 RETURNING position INTO pos;
 INSERT INTO metis.changes(user_id,position,entity,entity_id,revision,deleted,snapshot)
 VALUES(NEW.user_id,pos,NEW.kind,NEW.id,NEW.revision,NEW.deleted_at IS NOT NULL,
 jsonb_build_object('id',NEW.id,'kind',NEW.kind,'title',NEW.title,'body',NEW.body,'state',NEW.state,'pinned',NEW.pinned,
 'revision',NEW.revision,'createdAt',NEW.created_at,'updatedAt',NEW.updated_at,'deletedAt',NEW.deleted_at) || CASE WHEN NEW.kind='project' THEN jsonb_build_object('work',NEW.work) ELSE '{}'::jsonb END);
 RETURN NEW;
END; $$;
CREATE OR REPLACE FUNCTION metis.capture_task_change() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE next_position bigint;
BEGIN
    INSERT INTO metis.change_heads(user_id,position) VALUES(NEW.user_id,1)
    ON CONFLICT(user_id) DO UPDATE SET position=metis.change_heads.position+1
    RETURNING position INTO next_position;
    INSERT INTO metis.changes(user_id,position,entity,entity_id,revision,deleted,snapshot)
    VALUES(NEW.user_id,next_position,'task',NEW.id,NEW.revision,NEW.deleted_at IS NOT NULL,
        jsonb_build_object('id',NEW.id,'title',NEW.title,'completed',NEW.completed,
            'revision',NEW.revision,'createdAt',NEW.created_at,'updatedAt',NEW.updated_at,'deletedAt',NEW.deleted_at,'projectId',NEW.project_id,'dueDate',to_char(NEW.due_date,'YYYY-MM-DD'),'priority',NEW.priority,'work',NEW.work));
    RETURN NEW;
END;
$$;
INSERT INTO metis.schema_migrations(version,name) VALUES(10,'work_management');
COMMIT;
