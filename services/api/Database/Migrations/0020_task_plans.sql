-- C1. Extend the work validator without rewriting existing task payloads.
BEGIN;
CREATE OR REPLACE FUNCTION metis.valid_work(p jsonb,k text) RETURNS boolean
LANGUAGE plpgsql IMMUTABLE SET search_path=pg_catalog AS $$
DECLARE v jsonb; q jsonb; field_name text; n numeric;
BEGIN
 IF p IS NULL OR octet_length(p::text)>32768 OR jsonb_typeof(p)<>'object' OR k NOT IN ('task','project') THEN RETURN false; END IF;

 IF p ? 'taskPlan' THEN
   q:=p->'taskPlan';
   IF k<>'task' OR jsonb_typeof(q)<>'object' THEN RETURN false; END IF;
   IF NOT(q ?& ARRAY['startDate','status','group','checklist','attachments'])
      OR (SELECT count(*) FROM jsonb_object_keys(q))<>5
      OR jsonb_typeof(q->'startDate')<>'string'
      OR (q->>'startDate'<>'' AND NOT metis.valid_record_date(q->>'startDate'))
      OR jsonb_typeof(q->'checklist')<>'array' OR jsonb_typeof(q->'attachments')<>'array'
   THEN RETURN false; END IF;
   FOREACH field_name IN ARRAY ARRAY['status','group'] LOOP
     IF jsonb_typeof(q->field_name)<>'string' OR char_length(q->>field_name)>60
        OR (q->>field_name)<>btrim(q->>field_name) OR (q->>field_name)~'[[:cntrl:]]'
     THEN RETURN false; END IF;
   END LOOP;
   IF jsonb_array_length(q->'checklist')>100 OR jsonb_array_length(q->'attachments')>20 THEN RETURN false; END IF;
   FOR v IN SELECT value FROM jsonb_array_elements(q->'checklist') LOOP
     IF jsonb_typeof(v)<>'object' THEN RETURN false; END IF;
     IF NOT(v ?& ARRAY['title','done']) OR (SELECT count(*) FROM jsonb_object_keys(v))<>2
        OR jsonb_typeof(v->'title')<>'string' OR btrim(v->>'title')='' OR char_length(v->>'title')>200
        OR (v->>'title')~'[[:cntrl:]]' OR jsonb_typeof(v->'done')<>'boolean'
     THEN RETURN false; END IF;
   END LOOP;
   IF EXISTS(SELECT 1 FROM jsonb_array_elements(q->'attachments') a(id)
             WHERE jsonb_typeof(id)<>'string' OR (id#>>'{}') !~ '^[0-9a-f]{32}$' OR id=to_jsonb(repeat('0',32)))
      OR (SELECT count(DISTINCT value) FROM jsonb_array_elements(q->'attachments'))<>jsonb_array_length(q->'attachments')
   THEN RETURN false; END IF;
   p:=p-'taskPlan';
 END IF;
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
INSERT INTO metis.schema_migrations(version,name) VALUES(20,'task_plans') ON CONFLICT(version) DO NOTHING;
COMMIT;
