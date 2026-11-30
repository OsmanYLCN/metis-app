-- Package 4, part 1. Run once after 0012. No credentials or real financial data.
BEGIN;
CREATE FUNCTION metis.valid_money_book(p jsonb) RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path=pg_catalog AS $$
 SELECT coalesce(jsonb_typeof(p)='object' AND (SELECT count(*)=4 FROM jsonb_object_keys(p)) AND p ?& ARRAY['accountId','memo','voided','reason']
 AND (p->'accountId'='null'::jsonb OR (p->>'accountId' ~ '^[a-f0-9]{32}$' AND p->>'accountId'<>'00000000000000000000000000000000'))
 AND jsonb_typeof(p->'memo')='string' AND length(p->>'memo')<=2000 AND (p->>'memo') !~ '[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]'
 AND jsonb_typeof(p->'reason')='string' AND length(p->>'reason')<=500 AND (p->>'reason') !~ '[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]' AND jsonb_typeof(p->'voided')='boolean',false)
$$;
CREATE FUNCTION metis.valid_money_payload(kind text,p jsonb) RETURNS boolean LANGUAGE plpgsql STABLE SET search_path=pg_catalog AS $$
DECLARE v numeric;
BEGIN
 IF jsonb_typeof(p)<>'object' OR length(p::text)>20000 OR p->>'currency'<>'TRY' OR jsonb_typeof(p->'title')<>'string' OR btrim(p->>'title')='' OR btrim(p->>'title')<>p->>'title' OR p->>'title' ~ '[[:cntrl:]]' THEN RETURN false; END IF;
 IF kind='account' THEN
  IF (SELECT count(*) FROM jsonb_object_keys(p))<>6 OR NOT p ?& ARRAY['title','kind','currency','openingCents','openingDate','archived'] OR length(p->>'title')>100 OR p->>'kind' NOT IN ('cash','bank') OR jsonb_typeof(p->'archived')<>'boolean' OR jsonb_typeof(p->'openingCents')<>'number' THEN RETURN false; END IF;
  v:=(p->>'openingCents')::numeric;
  RETURN v=trunc(v) AND abs(v)<=999999999999 AND p->>'openingDate' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' AND to_char((p->>'openingDate')::date,'YYYY-MM-DD')=p->>'openingDate';
 ELSIF kind='transfer' THEN
  IF (SELECT count(*) FROM jsonb_object_keys(p))<>9 OR NOT p ?& ARRAY['title','fromAccountId','toAccountId','amountCents','entryDate','currency','memo','voided','reason'] OR length(p->>'title')>200 OR jsonb_typeof(p->'amountCents')<>'number' THEN RETURN false; END IF;
  v:=(p->>'amountCents')::numeric;
  RETURN v=trunc(v) AND v BETWEEN 1 AND 999999999999 AND p->>'fromAccountId'<>p->>'toAccountId'
   AND metis.valid_money_book(jsonb_build_object('accountId',p->'fromAccountId','memo',p->'memo','voided',p->'voided','reason',p->'reason')) AND p->'fromAccountId'<>'null'::jsonb
   AND metis.valid_money_book(jsonb_build_object('accountId',p->'toAccountId','memo',p->'memo','voided',p->'voided','reason',p->'reason')) AND p->'toAccountId'<>'null'::jsonb
   AND p->>'entryDate' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' AND to_char((p->>'entryDate')::date,'YYYY-MM-DD')=p->>'entryDate';
 END IF;
 RETURN false;
EXCEPTION WHEN invalid_text_representation OR numeric_value_out_of_range OR datetime_field_overflow OR invalid_datetime_format THEN RETURN false;
END; $$;
CREATE FUNCTION metis.money_refs(kind text,p jsonb) RETURNS TABLE(account_id text) LANGUAGE sql IMMUTABLE SET search_path=pg_catalog AS $$
 SELECT p->'book'->>'accountId' WHERE kind='finance' AND p->'book'->>'accountId' IS NOT NULL
 UNION SELECT p->>'fromAccountId' WHERE kind='transfer' AND p->>'fromAccountId' IS NOT NULL
 UNION SELECT p->>'toAccountId' WHERE kind='transfer' AND p->>'toAccountId' IS NOT NULL
$$;
CREATE OR REPLACE FUNCTION metis.valid_domain_payload(kind text,p jsonb) RETURNS boolean LANGUAGE sql STABLE SET search_path=pg_catalog AS $$
 SELECT CASE WHEN kind IN ('account','transfer') THEN coalesce(metis.valid_money_payload(kind,p),false)
 WHEN kind='finance' AND p ? 'book' THEN coalesce(metis.valid_money_book(p->'book'),false) AND metis.valid_domain_payload_v11(kind,p-'book')
 WHEN kind IN ('practice','checkin') THEN coalesce(metis.valid_cadence_payload(kind,p),false)
 ELSE metis.valid_domain_payload_v11(kind,p) END
$$;
ALTER TABLE metis.domain_records DROP CONSTRAINT domain_records_kind_check;
ALTER TABLE metis.domain_records ADD CONSTRAINT domain_records_kind_check CHECK(kind IN('goal','event','finance','budget','practice','checkin','account','transfer'));
ALTER TABLE metis.changes DROP CONSTRAINT changes_entity_check;
ALTER TABLE metis.changes ADD CONSTRAINT changes_entity_check CHECK(entity IN('task','note','project','goal','event','finance','budget','practice','checkin','account','transfer'));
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
 OR p_kind IS NULL OR p_kind NOT IN ('goal','event','finance','budget','practice','checkin','account','transfer') OR p_action IS NULL OR p_action NOT IN ('create','update','delete')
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

 -- Financial records use whole-record revision conflicts; never mix transfer legs.
 IF p_kind IN ('account','transfer') AND p_action='delete' THEN RETURN QUERY SELECT 'invalid'::text,NULL::bigint; RETURN; END IF;
 IF p_kind IN ('finance','transfer') AND p_action<>'delete' THEN
  IF entry_found AND merged IS DISTINCT FROM current_entry.payload AND (p_kind='transfer' OR p_payload ? 'book')
   AND btrim(coalesce(CASE WHEN p_kind='finance' THEN merged->'book'->>'reason' ELSE merged->>'reason' END,''))='' THEN RETURN QUERY SELECT 'invalid'::text,NULL::bigint; RETURN; END IF;
  FOR ref IN SELECT account_id FROM metis.money_refs(p_kind,merged) LOOP
   SELECT * INTO source_entry FROM metis.domain_records WHERE user_id=p_user AND id=ref.account_id::uuid AND kind='account' AND deleted_at IS NULL;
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
REVOKE ALL ON FUNCTION metis.valid_money_book(jsonb),metis.valid_money_payload(text,jsonb),metis.money_refs(text,jsonb) FROM PUBLIC,anon,authenticated,service_role,metis_reader,metis_writer;
INSERT INTO metis.schema_migrations(version,name) VALUES(13,'money');
COMMIT;
