-- G2. Extend automation validation without changing existing rules.
BEGIN;
CREATE OR REPLACE FUNCTION metis.valid_automation_payload(p jsonb) RETURNS boolean LANGUAGE plpgsql STABLE SET search_path=pg_catalog AS $$
DECLARE fields text[]:=ARRAY['title','enabled','trigger','at','timeZone','startDate','weekdays','projectId','action','actionTitle','body','lifecycle'];f text;v jsonb;n numeric;seen integer[]:=ARRAY[]::integer[];
BEGIN
 IF jsonb_typeof(p) IS DISTINCT FROM 'object' OR NOT p ?& fields OR (SELECT count(*) FROM jsonb_object_keys(p - 'threshold' - 'endDate'))<>12 THEN RETURN false;END IF;
 FOREACH f IN ARRAY ARRAY['title','actionTitle','trigger','at','timeZone','startDate','action','lifecycle'] LOOP
  IF jsonb_typeof(p->f) IS DISTINCT FROM 'string' OR char_length(p->>f)=0 OR p->>f<>btrim(p->>f) OR p->>f~'[[:cntrl:]]' THEN RETURN false;END IF;
 END LOOP;
 IF char_length(p->>'title')>200 OR char_length(p->>'actionTitle')>200 OR jsonb_typeof(p->'body') IS DISTINCT FROM 'string' OR char_length(p->>'body')>3000 OR jsonb_typeof(p->'enabled') IS DISTINCT FROM 'boolean' OR p->>'trigger' NOT IN('daily','weekly','taskDue','goalDue','projectProgress','budget','billDue') OR p->>'action' NOT IN('notify','task','note') OR (p->>'trigger'='taskDue' AND p->>'action'<>'notify') OR p->>'lifecycle' NOT IN('active','trashed')
 OR p->>'at' !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' OR NOT metis.valid_record_date(p->>'startDate')
 OR char_length(p->>'timeZone')>100 OR NOT EXISTS(SELECT 1 FROM pg_timezone_names WHERE name=p->>'timeZone') THEN RETURN false;END IF;
 IF p->'projectId'<>'null'::jsonb AND (jsonb_typeof(p->'projectId')<>'string' OR p->>'projectId'!~'^[a-f0-9]{32}$' OR p->>'projectId'='00000000000000000000000000000000') THEN RETURN false;END IF;
 IF p ? 'endDate' AND (jsonb_typeof(p->'endDate')<>'string' OR NOT metis.valid_record_date(p->>'endDate') OR p->>'endDate'<p->>'startDate') THEN RETURN false; END IF;
 IF p->>'trigger' IN ('goalDue','projectProgress','budget','billDue') THEN
   IF jsonb_typeof(p->'threshold') IS DISTINCT FROM 'number' OR p->>'threshold' !~ '^[0-9]{1,3}$' THEN RETURN false; END IF;
   n:=(p->>'threshold')::integer;
   IF p->>'trigger' IN ('goalDue','billDue') THEN
     IF n NOT BETWEEN 0 AND 30 THEN RETURN false; END IF;
   ELSIF n NOT BETWEEN 1 AND 100 THEN RETURN false;
   END IF;
   IF (p->>'trigger'='projectProgress')<>(p->'projectId'<>'null'::jsonb) THEN RETURN false; END IF;
   IF p->>'trigger' IN ('budget','billDue') AND p->>'action'<>'notify' THEN RETURN false; END IF;
 ELSIF p ? 'threshold' THEN RETURN false;
 END IF;
 IF jsonb_typeof(p->'weekdays') IS DISTINCT FROM 'array' OR jsonb_array_length(p->'weekdays') NOT BETWEEN 1 AND 7 THEN RETURN false;END IF;
 FOR v IN SELECT value FROM jsonb_array_elements(p->'weekdays') LOOP
  IF jsonb_typeof(v)<>'number' THEN RETURN false;END IF;n:=(v#>>'{}')::numeric;
  IF n<>trunc(n) OR n NOT BETWEEN 1 AND 7 OR n::integer=ANY(seen) THEN RETURN false;END IF;seen:=array_append(seen,n::integer);
 END LOOP;RETURN true;
EXCEPTION WHEN invalid_text_representation OR numeric_value_out_of_range THEN RETURN false;
END; $$;
COMMIT;
