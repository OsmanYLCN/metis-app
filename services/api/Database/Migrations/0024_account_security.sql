-- Run once after 0023. No client may supply an account id to the public functions.
BEGIN;

CREATE OR REPLACE FUNCTION metis.session_allowed(account uuid, sid uuid, assurance text)
RETURNS boolean LANGUAGE sql SECURITY DEFINER STABLE SET search_path = '' AS $$
 SELECT EXISTS (
   SELECT 1 FROM auth.sessions s WHERE s.id=sid AND s.user_id=account
   AND (s.not_after IS NULL OR s.not_after>now())
   AND (NOT EXISTS(SELECT 1 FROM auth.mfa_factors f WHERE f.user_id=account AND f.status='verified')
        OR (assurance='aal2' AND s.aal='aal2'))
 )
$$;
REVOKE ALL ON FUNCTION metis.session_allowed(uuid,uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION metis.session_allowed(uuid,uuid,text) TO metis_reader;

CREATE OR REPLACE FUNCTION public.metis_my_sessions()
RETURNS TABLE(session_key uuid, current_device boolean, created_at timestamptz, last_seen timestamptz, platform text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE me uuid:=auth.uid(); sid uuid:=(auth.jwt()->>'session_id')::uuid;
BEGIN
 IF NOT metis.session_allowed(me,sid,auth.jwt()->>'aal') THEN RAISE EXCEPTION 'reauthenticate'; END IF;
 RETURN QUERY SELECT s.id,s.id=sid,s.created_at,coalesce(s.refreshed_at,s.updated_at,s.created_at),
    CASE WHEN s.user_agent ILIKE '%Windows%' THEN 'Windows'
         WHEN s.user_agent ILIKE '%Android%' THEN 'Android'
         WHEN s.user_agent ILIKE '%iPhone%' OR s.user_agent ILIKE '%iPad%' THEN 'iOS'
         WHEN s.user_agent ILIKE '%Macintosh%' THEN 'macOS'
         WHEN s.user_agent ILIKE '%Linux%' THEN 'Linux' ELSE 'Diğer' END
 FROM auth.sessions s WHERE s.user_id=me AND (s.not_after IS NULL OR s.not_after>now())
 ORDER BY (s.id=sid) DESC,4 DESC;
END $$;

CREATE OR REPLACE FUNCTION public.metis_end_session(target_session uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE me uuid:=auth.uid(); sid uuid:=(auth.jwt()->>'session_id')::uuid;
BEGIN
 IF NOT metis.session_allowed(me,sid,auth.jwt()->>'aal') THEN RAISE EXCEPTION 'reauthenticate'; END IF;
 DELETE FROM auth.sessions WHERE user_id=me AND id=target_session AND id<>sid;
 RETURN FOUND;
END $$;

CREATE OR REPLACE FUNCTION public.metis_delete_account(confirmation text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE me uuid:=auth.uid(); sid uuid:=(auth.jwt()->>'session_id')::uuid;
BEGIN
 IF confirmation IS DISTINCT FROM 'HESABIMI SIL'
    OR NOT metis.session_allowed(me,sid,auth.jwt()->>'aal')
    OR NOT EXISTS(SELECT 1 FROM auth.sessions WHERE user_id=me AND id=sid AND created_at>now()-interval '5 minutes')
    OR NOT EXISTS(SELECT 1 FROM jsonb_array_elements(auth.jwt()->'amr') a
                  WHERE a->>'method'='password' AND (a->>'timestamp')::bigint>extract(epoch from now())-300)
 THEN RAISE EXCEPTION 'reauthenticate'; END IF;
 DELETE FROM auth.users WHERE id=me;
 RETURN FOUND;
END $$;

REVOKE ALL ON FUNCTION public.metis_my_sessions(),public.metis_end_session(uuid),public.metis_delete_account(text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.metis_my_sessions(),public.metis_end_session(uuid),public.metis_delete_account(text) TO authenticated;
NOTIFY pgrst, 'reload schema';
COMMIT;
