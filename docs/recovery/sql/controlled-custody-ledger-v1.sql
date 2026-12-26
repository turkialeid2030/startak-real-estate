-- Controlled migration: do not apply to production without approved change control.
-- Use a separate non-owner, NOSUPERUSER NOBYPASSRLS runtime role.
CREATE TABLE IF NOT EXISTS public.startak_evidence_custody (
 tenant_id text NOT NULL, case_ref text NOT NULL, evidence_ref text NOT NULL,
 content_sha256 text NOT NULL CHECK (content_sha256 ~ '^[a-f0-9]{64}$'),
 revision integer NOT NULL CHECK (revision BETWEEN 1 AND 1000),
 head_sha256 text NOT NULL CHECK (head_sha256 ~ '^[a-f0-9]{64}$'),
 ledger jsonb NOT NULL CHECK (jsonb_typeof(ledger)='object'),
 PRIMARY KEY (tenant_id, case_ref, evidence_ref)
);
ALTER TABLE public.startak_evidence_custody ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.startak_evidence_custody FORCE ROW LEVEL SECURITY;
REVOKE ALL ON public.startak_evidence_custody FROM PUBLIC;
DROP POLICY IF EXISTS startak_custody_scope ON public.startak_evidence_custody;
CREATE POLICY startak_custody_scope ON public.startak_evidence_custody
 USING (tenant_id=nullif(current_setting('startak.tenant_id',true),'') AND case_ref=nullif(current_setting('startak.case_ref',true),''))
 WITH CHECK (tenant_id=nullif(current_setting('startak.tenant_id',true),'') AND case_ref=nullif(current_setting('startak.case_ref',true),''));
-- Explicit operator GRANT SELECT, INSERT, UPDATE only to approved runtime role.
-- No DELETE, no owner privileges, no witness writes via this database role.

-- Defense in depth: a runtime UPDATE may only append one event, preserving
-- scope, content, ledger metadata and every previous event exactly.
-- Apply the migration atomically under the separate migration owner.
-- This is not signature verification, an external witness, or administrator-proof WORM.
CREATE OR REPLACE FUNCTION public.startak_custody_append_only_guard()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog AS $$
BEGIN
 IF NEW.tenant_id IS DISTINCT FROM OLD.tenant_id
    OR NEW.case_ref IS DISTINCT FROM OLD.case_ref
    OR NEW.evidence_ref IS DISTINCT FROM OLD.evidence_ref
    OR NEW.content_sha256 IS DISTINCT FROM OLD.content_sha256
    OR NEW.revision IS DISTINCT FROM OLD.revision + 1
    OR NEW.head_sha256 IS NOT DISTINCT FROM OLD.head_sha256
    OR (NEW.ledger - 'events') IS DISTINCT FROM (OLD.ledger - 'events')
    OR jsonb_typeof(OLD.ledger->'events') IS DISTINCT FROM 'array'
    OR jsonb_typeof(NEW.ledger->'events') IS DISTINCT FROM 'array'
 THEN RAISE EXCEPTION 'CUSTODY_APPEND_ONLY_VIOLATION' USING ERRCODE='23514'; END IF;
 IF jsonb_array_length(OLD.ledger->'events') IS DISTINCT FROM OLD.revision
    OR jsonb_array_length(NEW.ledger->'events') IS DISTINCT FROM NEW.revision
    OR ((NEW.ledger->'events') - OLD.revision) IS DISTINCT FROM (OLD.ledger->'events')
    OR (NEW.ledger->'events'->OLD.revision->'event'->'sequence') IS DISTINCT FROM to_jsonb(NEW.revision)
    OR (NEW.ledger->'events'->OLD.revision->'event'->>'previousHashSha256') IS DISTINCT FROM OLD.head_sha256
 THEN RAISE EXCEPTION 'CUSTODY_APPEND_ONLY_VIOLATION' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS startak_custody_append_only ON public.startak_evidence_custody;
CREATE TRIGGER startak_custody_append_only BEFORE UPDATE ON public.startak_evidence_custody
 FOR EACH ROW EXECUTE FUNCTION public.startak_custody_append_only_guard();
