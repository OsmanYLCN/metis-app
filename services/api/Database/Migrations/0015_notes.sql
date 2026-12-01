-- Package 5 / notes. Run once after 0014. No credentials.
BEGIN;
CREATE FUNCTION metis.valid_note_library(p jsonb) RETURNS boolean LANGUAGE plpgsql IMMUTABLE SET search_path=pg_catalog AS $$
DECLARE v jsonb;
BEGIN
 IF p IS NULL OR jsonb_typeof(p)<>'object' OR NOT p ?& ARRAY['collection','tags','lifecycle'] OR (SELECT count(*) FROM jsonb_object_keys(p))<>3 THEN RETURN false; END IF;
 IF jsonb_typeof(p->'collection') IS DISTINCT FROM 'string' OR char_length(p->>'collection')>80 OR p->>'collection'<>btrim(p->>'collection') OR p->>'collection'~'[[:cntrl:]]'
 OR jsonb_typeof(p->'lifecycle') IS DISTINCT FROM 'string' OR p->>'lifecycle' NOT IN ('active','archived','trashed') OR jsonb_typeof(p->'tags') IS DISTINCT FROM 'array' THEN RETURN false; END IF;
 IF jsonb_array_length(p->'tags')>20 OR (SELECT count(*)<>count(DISTINCT lower(value)) FROM jsonb_array_elements_text(p->'tags')) THEN RETURN false; END IF;
 FOR v IN SELECT value FROM jsonb_array_elements(p->'tags') LOOP
 IF jsonb_typeof(v)<>'string' OR char_length(v#>>'{}') NOT BETWEEN 1 AND 40 OR v#>>'{}'<>btrim(v#>>'{}') OR v#>>'{}'~'[[:cntrl:]]' THEN RETURN false; END IF;
 END LOOP;RETURN true;
END; $$;
ALTER TABLE metis.workspace_entries ADD COLUMN library jsonb NOT NULL DEFAULT '{"collection":"","tags":[],"lifecycle":"active"}'::jsonb CHECK(metis.valid_note_library(library));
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
  IF (SELECT count(*) FROM jsonb_object_keys(p_payload-'work'-'library'))<>4 OR (p_payload ? 'work' AND (p_kind<>'project' OR NOT metis.valid_work(p_payload->'work','project')))
  OR (p_payload ? 'library' AND (p_kind<>'note' OR NOT metis.valid_note_library(p_payload->'library')))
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
  INSERT INTO metis.workspace_entries(user_id,id,kind,title,body,state,pinned,work,library)
  VALUES(p_user,p_id,p_kind,p_payload->>'title',p_payload->>'body',p_payload->>'state',(p_payload->>'pinned')::boolean,coalesce(p_payload->'work','{"description":"","stage":"todo","parentId":null,"dependencies":[],"labels":[],"fields":[],"milestones":[],"links":[],"lifecycle":"active","estimateMinutes":0}'::jsonb),coalesce(p_payload->'library','{"collection":"","tags":[],"lifecycle":"active"}'::jsonb))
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
   library=coalesce(p_payload->'library',library),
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
 'revision',NEW.revision,'createdAt',NEW.created_at,'updatedAt',NEW.updated_at,'deletedAt',NEW.deleted_at) || CASE WHEN NEW.kind='project' THEN jsonb_build_object('work',NEW.work) ELSE jsonb_build_object('library',NEW.library) END);
 RETURN NEW;
END; $$;
REVOKE ALL ON FUNCTION metis.valid_note_library(jsonb) FROM PUBLIC,anon,authenticated,service_role,metis_reader,metis_writer;
INSERT INTO metis.schema_migrations(version,name) VALUES(15,'notes');
COMMIT;
