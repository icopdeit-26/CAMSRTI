-- Dedicated native synthetic staging CRM fixtures; no approvals or real contact details.
DO $guard$ BEGIN
 IF current_database()<>'camsrti_simulation' OR current_user<>'cams_simulation_owner'
 OR (SELECT count(*) FROM public._rti_schema_migrations)<>19
 OR (SELECT count(*) FROM pg_policies WHERE schemaname='public')<>65
 OR (SELECT count(*) FROM public.tenants WHERE slug IN ('rti-hq','rti-jakarta','rti-surabaya'))<>3
 OR (SELECT count(*) FROM public.programs WHERE status='draft')<>10
 OR EXISTS(SELECT 1 FROM public.users) OR EXISTS(SELECT 1 FROM public.feature_flags WHERE is_enabled)
 OR EXISTS(SELECT 1 FROM public.campaigns) OR EXISTS(SELECT 1 FROM public.leads)
 OR EXISTS(SELECT 1 FROM public.admission_applications) OR EXISTS(SELECT 1 FROM public.commission_rules)
 THEN RAISE EXCEPTION 'Expected isolated reference baseline'; END IF;
END $guard$;
--> statement-breakpoint
SELECT pg_advisory_xact_lock(79132601);
--> statement-breakpoint
INSERT INTO public.campaigns(tenant_id,code,name,channel,budget_amount,spent_amount,status,start_date,end_date)
SELECT id,'SIM-CMP-'||region_code,'SIM '||region_code||' acquisition campaign','digital',10000000,0,'active',now(),now()+interval '30 days' FROM public.tenants;
--> statement-breakpoint
INSERT INTO public.leads(tenant_id,lead_code,full_name,email,phone,lead_type,interested_program_code,source,campaign_id,score,stage,notes)
SELECT t.id,'SIM-LEAD-'||t.region_code||'-'||p.code,'SIM Applicant '||t.region_code||' '||p.code,
 lower(t.region_code||'.'||p.code)||'@simulation.example.invalid','SIM-NOT-A-PHONE','individual',p.code,'synthetic_campaign',c.id,
 CASE WHEN p.code LIKE '%I01' THEN 75 ELSE 40 END,
 CASE WHEN p.code LIKE '%I01' OR p.code='CF-001' THEN 'qualified' ELSE 'new' END,'Synthetic scenario; no contact permitted'
FROM public.tenants t JOIN public.campaigns c ON c.tenant_id=t.id CROSS JOIN public.programs p;
--> statement-breakpoint
INSERT INTO public.admission_applications(tenant_id,application_number,lead_id,applicant_name,applicant_email,applicant_phone,program_code,documents_verified,status)
SELECT tenant_id,'SIM-ADM-'||substr(lead_code,10),id,full_name,email,phone,interested_program_code,'pending','submitted'
FROM public.leads WHERE stage='qualified';
--> statement-breakpoint
INSERT INTO public.commission_rules(tenant_id,rule_code,name,commission_type,rate,effective_date,is_active)
SELECT id,'SIM-COMM-'||region_code,'SIM 5 percent enrollment commission','percentage',5,now(),'active' FROM public.tenants;
--> statement-breakpoint
DO $check$ BEGIN
 IF (SELECT count(*) FROM public.campaigns)<>3 OR (SELECT count(*) FROM public.leads)<>30
 OR (SELECT count(*) FROM public.admission_applications WHERE status='submitted' AND reviewed_by IS NULL AND reviewed_at IS NULL)<>12
 OR (SELECT count(*) FROM public.commission_rules)<>3
 OR EXISTS(SELECT 1 FROM public.leads WHERE email NOT LIKE '%@simulation.example.invalid')
 OR EXISTS(SELECT 1 FROM public.feature_flags WHERE is_enabled) THEN RAISE EXCEPTION 'Fixture acceptance failed'; END IF;
END $check$;
