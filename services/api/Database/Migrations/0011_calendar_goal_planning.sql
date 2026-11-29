-- Package 3, part 1. Run after 0010. No credentials or user records are seeded.
BEGIN;
CREATE FUNCTION metis.valid_base_domain_payload(kind text,p jsonb) RETURNS boolean
LANGUAGE plpgsql IMMUTABLE SET search_path=pg_catalog AS $$
DECLARE fields text[]; n numeric;
BEGIN
 IF p IS NULL OR jsonb_typeof(p)<>'object' THEN RETURN false; END IF;
 fields:=CASE kind
 WHEN 'goal' THEN ARRAY['title','description','state','targetDate','progress']
 WHEN 'event' THEN ARRAY['title','details','eventDate','startTime','endTime']
 WHEN 'finance' THEN ARRAY['title','direction','category','amountCents','entryDate','currency']
 WHEN 'budget' THEN ARRAY['month','category','limitCents','currency'] ELSE NULL END;
 IF fields IS NULL OR NOT (p ?& fields) OR (SELECT count(*) FROM jsonb_object_keys(p))<>cardinality(fields) THEN RETURN false; END IF;
 IF kind<>'budget' AND NOT metis.valid_record_text(p->'title',200,false) THEN RETURN false; END IF;
 IF kind='goal' THEN
  IF NOT metis.valid_record_text(p->'description',10000,true) OR jsonb_typeof(p->'progress')<>'number' THEN RETURN false; END IF;
  n:=(p->>'progress')::numeric;
  RETURN coalesce(p->>'state' IN ('active','paused','done') AND n=trunc(n) AND n BETWEEN 0 AND 100
   AND ((p->'targetDate')='null'::jsonb OR (jsonb_typeof(p->'targetDate')='string' AND metis.valid_record_date(p->>'targetDate'))),false);
 ELSIF kind='event' THEN
  RETURN coalesce(metis.valid_record_text(p->'details',5000,true) AND metis.valid_record_date(p->>'eventDate')
   AND ((p->'startTime')='null'::jsonb OR (jsonb_typeof(p->'startTime')='string' AND p->>'startTime' ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'))
   AND ((p->'endTime')='null'::jsonb OR (jsonb_typeof(p->'endTime')='string' AND p->>'endTime' ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
    AND jsonb_typeof(p->'startTime')='string' AND p->>'endTime'>p->>'startTime')),false);
 ELSE
  IF NOT metis.valid_record_text(p->'category',60,false) OR p->>'currency' IS DISTINCT FROM 'TRY' THEN RETURN false; END IF;
  IF kind='finance' THEN
   IF jsonb_typeof(p->'amountCents')<>'number' THEN RETURN false; END IF;
   n:=(p->>'amountCents')::numeric;
   RETURN coalesce(n=trunc(n) AND n BETWEEN 1 AND 999999999999 AND p->>'direction' IN ('income','expense') AND metis.valid_record_date(p->>'entryDate'),false);
  ELSE
   IF jsonb_typeof(p->'limitCents')<>'number' THEN RETURN false; END IF;
   n:=(p->>'limitCents')::numeric;
   RETURN coalesce(n=trunc(n) AND n BETWEEN 1 AND 999999999999 AND jsonb_typeof(p->'month')='string'
    AND length(p->>'month')=7 AND metis.valid_record_date((p->>'month')||'-01'),false);
  END IF;
 END IF;
END; $$;

CREATE FUNCTION metis.calendar_occurs(seed date,r jsonb,d date) RETURNS boolean
LANGUAGE plpgsql IMMUTABLE SET search_path=pg_catalog AS $$
DECLARE step integer:=(r->>'interval')::integer; freq text:=r->>'frequency'; n integer; ordinal integer; wd integer; anchor date; days integer[]; skip integer;
BEGIN
 IF d<seed OR (r->>'until' IS NOT NULL AND d>(r->>'until')::date) THEN RETURN false; END IF;
 IF freq='none' THEN RETURN d=seed; END IF;
 IF freq='daily' THEN
  IF (d-seed)%step<>0 THEN RETURN false; END IF; ordinal:=(d-seed)/step+1;
 ELSIF freq='weekly' THEN
  anchor:=seed-(extract(isodow from seed)::integer-1);wd:=extract(isodow from d)::integer;
  SELECT array_agg(v::integer) INTO days FROM jsonb_array_elements_text(r->'weekdays') v;
  days:=coalesce(days,ARRAY[extract(isodow from seed)::integer]);n:=((d-anchor)/7);
  IF n%step<>0 OR NOT wd=ANY(days) THEN RETURN false; END IF;
  SELECT count(*) INTO skip FROM unnest(days) v WHERE v<extract(isodow from seed)::integer;
  SELECT n/step*cardinality(days)-skip+count(*) INTO ordinal FROM unnest(days) v WHERE v<=wd;
 ELSE
  n:=(extract(year from d)::integer-extract(year from seed)::integer)*12+extract(month from d)::integer-extract(month from seed)::integer;
  IF freq='yearly' THEN step:=step*12; END IF;
  IF n%step<>0 OR extract(day from d)<>extract(day from seed) THEN RETURN false; END IF;
  IF r->>'count' IS NULL THEN RETURN true; END IF;
  -- Build first-of-month candidates to avoid clamping 31st/29th to a different day.
  SELECT count(*) INTO ordinal FROM (SELECT 1 FROM generate_series(0,n,step) k
   WHERE extract(month from date_trunc('month',seed)+make_interval(months=>k)+(extract(day from seed)::integer-1)*interval '1 day')
     =extract(month from date_trunc('month',seed)+make_interval(months=>k)) LIMIT (r->>'count')::integer+1) q;
 END IF;
 RETURN r->>'count' IS NULL OR ordinal<=(r->>'count')::integer;
END; $$;
CREATE FUNCTION metis.valid_calendar_goal_plan(kind text,p jsonb,record jsonb) RETURNS boolean
LANGUAGE plpgsql STABLE SET search_path=pg_catalog AS $$
DECLARE r jsonb; e jsonb; v jsonb; n numeric; seen text[]:=ARRAY[]::text[]; fields text[];
BEGIN
 IF jsonb_typeof(p) IS DISTINCT FROM 'object' OR octet_length(p::text)>30000 THEN RETURN false; END IF;
 fields:=CASE kind WHEN 'goal' THEN ARRAY['mode','taskIds','projectId'] WHEN 'event' THEN ARRAY['timeZone','recurrence','exceptions','taskId','category'] END;
 IF fields IS NULL OR NOT p ?& fields OR (SELECT count(*) FROM jsonb_object_keys(p))<>cardinality(fields) THEN RETURN false; END IF;
 IF kind='goal' THEN
  IF jsonb_typeof(p->'mode') IS DISTINCT FROM 'string' OR p->>'mode' NOT IN ('manual','tasks','project') OR jsonb_typeof(p->'taskIds') IS DISTINCT FROM 'array' OR jsonb_array_length(p->'taskIds')>100 THEN RETURN false; END IF;
  FOR v IN SELECT * FROM jsonb_array_elements(p->'taskIds') LOOP
   IF jsonb_typeof(v)<>'string' OR v#>>'{}' !~ '^[0-9a-f]{32}$' OR v#>>'{}'='00000000000000000000000000000000' OR v#>>'{}'=ANY(seen) THEN RETURN false; END IF;seen:=array_append(seen,v#>>'{}');
  END LOOP;
  IF p->'projectId'<>'null'::jsonb AND (jsonb_typeof(p->'projectId')<>'string' OR p->>'projectId' !~ '^[0-9a-f]{32}$' OR p->>'projectId'='00000000000000000000000000000000') THEN RETURN false; END IF;
  RETURN coalesce(CASE p->>'mode' WHEN 'manual' THEN cardinality(seen)=0 AND p->'projectId'='null'::jsonb
   WHEN 'tasks' THEN cardinality(seen)>0 AND p->'projectId'='null'::jsonb WHEN 'project' THEN cardinality(seen)=0 AND p->'projectId'<>'null'::jsonb ELSE false END,false);
 END IF;
 IF jsonb_typeof(p->'timeZone') IS DISTINCT FROM 'string' OR length(p->>'timeZone')>100 OR (p->>'timeZone'<>'floating' AND NOT EXISTS(SELECT 1 FROM pg_timezone_names WHERE name=p->>'timeZone')) THEN RETURN false; END IF;
 IF jsonb_typeof(p->'category') IS DISTINCT FROM 'string' OR p->>'category' NOT IN ('event','block') OR (p->'taskId'<>'null'::jsonb AND (jsonb_typeof(p->'taskId')<>'string' OR p->>'taskId' !~ '^[0-9a-f]{32}$' OR p->>'taskId'='00000000000000000000000000000000')) THEN RETURN false; END IF;
 IF p->>'category'='block' AND (record->'startTime'='null'::jsonb OR record->'endTime'='null'::jsonb) THEN RETURN false; END IF;
 r:=p->'recurrence';fields:=ARRAY['frequency','interval','weekdays','until','count'];
 IF jsonb_typeof(r) IS DISTINCT FROM 'object' OR NOT r ?& fields OR (SELECT count(*) FROM jsonb_object_keys(r))<>5 THEN RETURN false; END IF;
 IF jsonb_typeof(r->'frequency') IS DISTINCT FROM 'string' OR r->>'frequency' NOT IN ('none','daily','weekly','monthly','yearly') OR jsonb_typeof(r->'interval')<>'number' THEN RETURN false; END IF;
 n:=(r->>'interval')::numeric;IF n<>trunc(n) OR n NOT BETWEEN 1 AND 99 THEN RETURN false; END IF;
 IF r->'count'<>'null'::jsonb THEN IF jsonb_typeof(r->'count')<>'number' THEN RETURN false; END IF;n:=(r->>'count')::numeric;IF n<>trunc(n) OR n NOT BETWEEN 1 AND 2000 THEN RETURN false; END IF; END IF;
 IF r->'until'<>'null'::jsonb AND (jsonb_typeof(r->'until')<>'string' OR NOT metis.valid_record_date(r->>'until') OR r->>'until'<record->>'eventDate') THEN RETURN false; END IF;
 IF jsonb_typeof(r->'weekdays') IS DISTINCT FROM 'array' OR jsonb_array_length(r->'weekdays')>7 OR (r->>'frequency'<>'weekly' AND jsonb_array_length(r->'weekdays')<>0) THEN RETURN false; END IF;
 FOR v IN SELECT * FROM jsonb_array_elements(r->'weekdays') LOOP
  IF jsonb_typeof(v)<>'number' THEN RETURN false; END IF;n:=(v#>>'{}')::numeric;IF n<>trunc(n) OR n NOT BETWEEN 1 AND 7 OR n::integer::text=ANY(seen) THEN RETURN false; END IF;seen:=array_append(seen,n::integer::text);
 END LOOP;seen:=ARRAY[]::text[];
 IF jsonb_typeof(p->'exceptions') IS DISTINCT FROM 'array' OR jsonb_array_length(p->'exceptions')>250 THEN RETURN false; END IF;
 FOR e IN SELECT * FROM jsonb_array_elements(p->'exceptions') LOOP
  fields:=ARRAY['date','cancelled','movedDate','startTime','endTime'];
  IF jsonb_typeof(e) IS DISTINCT FROM 'object' OR NOT e ?& fields OR (SELECT count(*) FROM jsonb_object_keys(e))<>5
   OR jsonb_typeof(e->'cancelled') IS DISTINCT FROM 'boolean' OR NOT metis.valid_record_date(e->>'date') OR NOT metis.valid_record_date(e->>'movedDate') OR e->>'date'=ANY(seen) THEN RETURN false; END IF;
  IF NOT metis.calendar_occurs((record->>'eventDate')::date,r,(e->>'date')::date) THEN RETURN false; END IF;
  IF NOT metis.valid_base_domain_payload('event',jsonb_build_object('title','x','details','','eventDate',e->>'movedDate','startTime',e->'startTime','endTime',e->'endTime')) THEN RETURN false; END IF;
  IF p->>'category'='block' AND e->'cancelled'='false'::jsonb AND (e->'startTime'='null'::jsonb OR e->'endTime'='null'::jsonb) THEN RETURN false; END IF;
  seen:=array_append(seen,e->>'date');
 END LOOP;
 RETURN true;
EXCEPTION WHEN invalid_text_representation OR numeric_value_out_of_range OR datetime_field_overflow OR invalid_datetime_format THEN RETURN false;
END; $$;
CREATE OR REPLACE FUNCTION metis.valid_domain_payload(kind text,p jsonb) RETURNS boolean
LANGUAGE plpgsql STABLE SET search_path=pg_catalog AS $$
BEGIN
 IF p ? 'plan' THEN
  RETURN kind IN ('event','goal') AND metis.valid_base_domain_payload(kind,p-'plan') AND coalesce(metis.valid_calendar_goal_plan(kind,p->'plan',p),false);
 END IF;
 RETURN metis.valid_base_domain_payload(kind,p);
END; $$;
CREATE FUNCTION metis.planning_refs(kind text,p jsonb) RETURNS TABLE(entity text,id text)
LANGUAGE sql IMMUTABLE SET search_path=pg_catalog AS $$
 SELECT 'task',p->>'taskId' WHERE kind='event' AND p->>'taskId' IS NOT NULL
 UNION ALL SELECT 'task',v FROM jsonb_array_elements_text(CASE WHEN kind='goal' THEN coalesce(p->'taskIds','[]') ELSE '[]' END) v
 UNION ALL SELECT 'project',p->>'projectId' WHERE kind='goal' AND p->>'projectId' IS NOT NULL
$$;
CREATE OR REPLACE FUNCTION metis.apply_domain_write(p_user uuid,p_operation uuid,p_id uuid,p_kind text,p_action text,p_expected bigint,p_payload jsonb)
RETURNS TABLE(outcome text,applied_revision bigint)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE claims jsonb:=coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb;
 req jsonb; receipt metis.domain_operations%ROWTYPE; current_entry metis.domain_records%ROWTYPE; rev bigint; stamp timestamptz; merged jsonb; ref record; entry_found boolean;
BEGIN
 IF session_user<>'metis_writer' OR p_user IS NULL OR p_user IS DISTINCT FROM (claims->>'sub')::uuid
 OR (claims->>'role') IS DISTINCT FROM 'authenticated' OR (claims->>'is_anonymous') IS DISTINCT FROM 'false'
 OR p_operation IS NULL OR p_operation='00000000-0000-0000-0000-000000000000'
 OR p_id IS NULL OR p_id='00000000-0000-0000-0000-000000000000'
 OR p_kind IS NULL OR p_kind NOT IN ('goal','event','finance','budget') OR p_action IS NULL OR p_action NOT IN ('create','update','delete')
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

REVOKE ALL ON FUNCTION metis.valid_base_domain_payload(text,jsonb),metis.calendar_occurs(date,jsonb,date),metis.valid_calendar_goal_plan(text,jsonb,jsonb),metis.planning_refs(text,jsonb) FROM PUBLIC,anon,authenticated,service_role,metis_reader,metis_writer;
INSERT INTO metis.schema_migrations(version,name) VALUES(11,'calendar_goal_planning');
COMMIT;
