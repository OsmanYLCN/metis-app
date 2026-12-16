-- B1: extend the 0011 plan validator. Existing rows and grants are unchanged.
BEGIN;
CREATE OR REPLACE FUNCTION metis.valid_calendar_goal_plan(kind text,p jsonb,record jsonb) RETURNS boolean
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
 IF jsonb_typeof(p->'category') IS DISTINCT FROM 'string' OR p->>'category' NOT IN ('event','block','reminder') OR (p->'taskId'<>'null'::jsonb AND (jsonb_typeof(p->'taskId')<>'string' OR p->>'taskId' !~ '^[0-9a-f]{32}$' OR p->>'taskId'='00000000000000000000000000000000')) THEN RETURN false; END IF;
 IF p->>'category'='reminder' AND jsonb_typeof(record->'startTime') IS DISTINCT FROM 'string' THEN RETURN false; END IF;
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
  IF p->>'category'='reminder' AND e->'cancelled'='false'::jsonb AND jsonb_typeof(e->'startTime') IS DISTINCT FROM 'string' THEN RETURN false; END IF;
  IF p->>'category'='block' AND e->'cancelled'='false'::jsonb AND (e->'startTime'='null'::jsonb OR e->'endTime'='null'::jsonb) THEN RETURN false; END IF;
  seen:=array_append(seen,e->>'date');
 END LOOP;
 RETURN true;
EXCEPTION WHEN invalid_text_representation OR numeric_value_out_of_range OR datetime_field_overflow OR invalid_datetime_format THEN RETURN false;
END; $$;
COMMIT;
