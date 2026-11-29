-- Isolated acceptance candidate only; requires existing direct tenant policies.
-- Application must establish these transaction-local capability contexts only
-- after credential verification (membership) or exact public code lookup.
-- These are SELECT policies, never write permissions. The trusted application
-- runtime can set custom GUCs; this is not a defense against arbitrary SQL execution.
CREATE POLICY cams_verified_membership_discovery ON public.tenant_memberships
 FOR SELECT USING (
   NULLIF(current_setting('app.tenant_id',true),'') IS NULL
   AND user_id = NULLIF(current_setting('app.auth_user_id',true),'')::uuid
   AND is_active
 );
CREATE POLICY cams_public_certificate_lookup ON public.certificates
 FOR SELECT USING (
   NULLIF(current_setting('app.tenant_id',true),'') IS NULL
   AND verification_code = NULLIF(current_setting('app.certificate_code',true),'')
 );
