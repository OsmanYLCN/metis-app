-- G1. Extend the existing shared assistant payload validator only.
BEGIN;
CREATE OR REPLACE FUNCTION metis.valid_assistant_payload(p jsonb) RETURNS boolean LANGUAGE plpgsql STABLE SET search_path=pg_catalog AS $$
DECLARE t jsonb;c jsonb;h jsonb;a jsonb;f text;ids text[]:=ARRAY[]::text[];done text[]:=ARRAY[]::text[];actions text[]:=ARRAY[]::text[];key text;stamp timestamptz;n numeric;
BEGIN
 IF NOT metis.assistant_fields(p,ARRAY['title','archived','turns','actions']) OR NOT metis.assistant_text(p->'title',120,true) OR jsonb_typeof(p->'archived')<>'boolean' OR jsonb_typeof(p->'turns')<>'array' OR jsonb_typeof(p->'actions')<>'array' OR jsonb_array_length(p->'turns')>50 OR jsonb_array_length(p->'actions')>100 OR octet_length(p::text)>2097152 THEN RETURN false;END IF;
 FOR t IN SELECT value FROM jsonb_array_elements(p->'turns') LOOP
  IF NOT metis.assistant_fields(t,ARRAY['id','day','prompt','context','history','provider','state','reply','model','inputTokens','outputTokens','truncated','at']) OR NOT metis.assistant_id(t->'id') OR t->>'id'=ANY(ids) OR NOT metis.valid_record_date(t->>'day') OR NOT metis.assistant_text(t->'prompt',4000,true) OR jsonb_typeof(t->'context')<>'array' OR jsonb_array_length(t->'context')>5 OR jsonb_typeof(t->'history')<>'array' OR jsonb_array_length(t->'history')>6 OR t->>'provider' NOT IN('demo','openai','ollama','personal') OR t->>'state' NOT IN('pending','done') OR NOT metis.assistant_text(t->'reply',6000) OR NOT metis.assistant_text(t->'model',100) OR jsonb_typeof(t->'truncated')<>'boolean' OR NOT metis.assistant_text(t->'at',100,true) THEN RETURN false;END IF;
  FOREACH f IN ARRAY ARRAY['day','provider','state'] LOOP IF jsonb_typeof(t->f)<>'string' THEN RETURN false;END IF;END LOOP;
  stamp:=(t->>'at')::timestamptz;IF NOT isfinite(stamp) THEN RETURN false;END IF;
  FOREACH f IN ARRAY ARRAY['inputTokens','outputTokens'] LOOP IF jsonb_typeof(t->f)<>'number' THEN RETURN false;END IF;n:=(t->>f)::numeric;IF n<>trunc(n) OR n NOT BETWEEN 0 AND 1000000 THEN RETURN false;END IF;END LOOP;
  ids:=array_append(ids,t->>'id');IF t->>'state'='done' THEN IF NOT metis.assistant_text(t->'reply',6000,true) THEN RETURN false;END IF;done:=array_append(done,t->>'id');END IF;
  FOR c IN SELECT value FROM jsonb_array_elements(t->'context') LOOP
   IF NOT metis.assistant_fields(c,ARRAY['kind','id','title','text']) OR jsonb_typeof(c->'kind')<>'string' OR c->>'kind' NOT IN('task','note','project','goal','event','file') OR NOT metis.assistant_id(c->'id') OR NOT metis.assistant_text(c->'title',200,true) OR NOT metis.assistant_text(c->'text',3000) THEN RETURN false;END IF;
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
COMMIT;
