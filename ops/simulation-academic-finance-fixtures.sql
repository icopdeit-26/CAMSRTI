-- Synthetic staging-only academic, faculty, lab and career reference fixtures.
-- Review exact target project/branch and run all statements atomically.
SELECT pg_advisory_xact_lock(79132601);
--> statement-breakpoint
DO $guard$ BEGIN
 IF current_database()<>'camsrti_simulation' OR current_user<>'cams_simulation_owner'
 OR (SELECT count(*) FROM public._rti_schema_migrations)<>19
 OR (SELECT count(*) FROM pg_policies WHERE schemaname='public')<>65
 OR (SELECT count(*) FROM public.organizations WHERE code LIKE 'SIM-%')<>3
 OR (SELECT count(*) FROM public.tenants)<>3
 OR (SELECT count(*) FROM public.programs WHERE status='draft')<>10
 OR (SELECT count(*) FROM public.cohorts WHERE status='proposed')<>30
 OR (SELECT count(*) FROM public.leads)<>30
 OR EXISTS(SELECT 1 FROM public.users) OR EXISTS(SELECT 1 FROM public.feature_flags WHERE is_enabled)
 OR EXISTS(SELECT 1 FROM public.learning_modules) OR EXISTS(SELECT 1 FROM public.assessments)
 OR EXISTS(SELECT 1 FROM public.trainer_rate_cards) OR EXISTS(SELECT 1 FROM public.lab_templates)
 OR EXISTS(SELECT 1 FROM public.employers) OR EXISTS(SELECT 1 FROM public.job_vacancies)
 THEN RAISE EXCEPTION 'Expected isolated simulation reference and CRM baseline'; END IF;
END $guard$;
--> statement-breakpoint
INSERT INTO public.learning_modules(program_id,module_code,title,sequence_order,content_type,estimated_minutes,content_body,curriculum_version,publication_status)
SELECT p.id,p.code||'-SIM-'||v.n,v.title,v.n,'lesson',v.minutes,'Synthetic placeholder for author and publisher acceptance; not a delivered lesson.',p.current_version,'draft'
FROM public.programs p CROSS JOIN (VALUES (1,'SIM Theory and control objectives',60),(2,'SIM Supervised practical and reflection',90)) v(n,title,minutes);
--> statement-breakpoint
INSERT INTO public.assessments(tenant_id,cohort_id,title,assessment_type,max_score,passing_score,rubric,publication_status)
SELECT c.tenant_id,c.id,'SIM '||v.title,v.kind,100,75,jsonb_build_object('simulation',true,'reviewRequired',true),'draft'
FROM public.cohorts c CROSS JOIN (VALUES ('Formative assessment','formative'),('Capstone assessment','capstone')) v(title,kind);
--> statement-breakpoint
INSERT INTO public.trainer_rate_cards(tenant_id,rate_card_code,trainer_grade,trainer_role,specialization,program_level,fee_unit,base_rate,effective_date,status)
SELECT t.id,'SIM-RC-'||t.region_code||'-'||v.track||'-'||v.role_code,v.grade,v.role_code,v.track,'INTERMEDIATE','manday',v.rate,now(),'draft'
FROM public.tenants t CROSS JOIN (VALUES
 ('OF','lead_trainer','T4',3500000),('OF','lab_instructor','T2',1800000),
 ('DF','lead_trainer','T4',3500000),('DF','lab_instructor','T2',1800000),
 ('GV','lead_trainer','T4',3500000),('GV','assessor','T3',2200000)
) v(track,role_code,grade,rate);
--> statement-breakpoint
INSERT INTO public.lab_templates(template_code,name,domain,isolation_profile,hourly_cost_amount,is_active)
VALUES ('SIM-LAB-CF','SIM foundation lab','networking','vlan_isolated_no_egress',0,false),
 ('SIM-LAB-OF','SIM authorized security lab','offensive_authorized','vlan_isolated_no_egress',0,false),
 ('SIM-LAB-DF','SIM defensive monitoring lab','soc_siem','vlan_isolated_no_egress',0,false),
 ('SIM-LAB-GV','SIM governance lab','grc_enterprise','vlan_isolated_no_egress',0,false);
--> statement-breakpoint
INSERT INTO public.employers(company_name,industry,contact_email,verified)
VALUES ('SIM Employer OF','Synthetic training','of@simulation.example.invalid',false),
 ('SIM Employer DF','Synthetic training','df@simulation.example.invalid',false),
 ('SIM Employer GV','Synthetic training','gv@simulation.example.invalid',false);
--> statement-breakpoint
INSERT INTO public.job_vacancies(employer_id,title,specialization_track,location,employment_type,status)
SELECT e.id,'SIM '||v.title,right(e.company_name,2),'Synthetic location','full_time','closed'
FROM public.employers e CROSS JOIN (VALUES ('Associate'),('Specialist'),('Analyst')) v(title);
--> statement-breakpoint
DO $check$ BEGIN
 IF (SELECT count(*) FROM public.learning_modules WHERE publication_status='draft' AND authored_by IS NULL AND published_by IS NULL)<>20
 OR (SELECT count(*) FROM public.assessments WHERE publication_status='draft' AND authored_by IS NULL AND published_by IS NULL)<>60
 OR (SELECT count(*) FROM public.trainer_rate_cards WHERE status='draft' AND approved_by IS NULL)<>18
 OR (SELECT count(*) FROM public.lab_templates WHERE NOT is_active)<>4
 OR (SELECT count(*) FROM public.employers WHERE NOT verified AND contact_email LIKE '%@simulation.example.invalid')<>3
 OR (SELECT count(*) FROM public.job_vacancies WHERE status='closed')<>9
 OR EXISTS(SELECT 1 FROM public.feature_flags WHERE is_enabled)
 OR EXISTS(SELECT 1 FROM public.users) THEN RAISE EXCEPTION 'Synthetic fixture acceptance failed'; END IF;
END $check$;
