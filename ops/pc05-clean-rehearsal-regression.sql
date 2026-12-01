-- Isolated acceptance only, runtime role, fixtures rollback even when successful.
-- Execute in a single transaction; report is transaction-local.
DO $t$
DECLARE ta uuid:='91000000-0000-4000-8000-000000000001'; tb uuid:='91000000-0000-4000-8000-000000000002'; t uuid; org uuid; k text; actor uuid; sp uuid; lev uuid; prog uuid; lab uuid; modid uuid; alt_enrollment uuid; cohort uuid; enrollment uuid; invoice uuid; assessment uuid; ar uuid; asub uuid; passport uuid; graduation uuid; certificate uuid; session uuid; attendance uuid; classcost uuid; labsession uuid; progress uuid; activity uuid; discussion uuid; document uuid; media uuid; question uuid; submission uuid; transcript uuid; contract uuid; settlement uuid; refund uuid; student uuid; partner uuid; cost_center uuid; ids jsonb:='{}'; x record; n int; results jsonb:='{}'; allowed bool; cname text; target_id uuid;
BEGIN
 IF current_user<>'cams_staging_app' OR current_database()<>'camsrti' THEN RAISE EXCEPTION 'wrong role/database'; END IF;
 BEGIN
 IF EXISTS(SELECT 1 FROM tenants) OR EXISTS(SELECT 1 FROM organizations) OR EXISTS(SELECT 1 FROM users) THEN RAISE EXCEPTION 'empty rehearsal required'; END IF;
 INSERT INTO organizations(code,name,legal_name,org_type) VALUES('PC05-TECH','Technical fixture','Technical fixture','HQ') RETURNING id INTO org;
 INSERT INTO tenants(id,organization_id,slug,name) VALUES(ta,org,'pc05-tenant-a','Fixture A'),(tb,org,'pc05-tenant-b','Fixture B');
 FOREACH t IN ARRAY ARRAY[ta,tb] LOOP
  k:=CASE WHEN t=ta THEN 'A' ELSE 'B' END;
  PERFORM set_config('app.tenant_id',t::text,true);
  INSERT INTO students(tenant_id,student_number,full_name,email) VALUES(t,'PC05-STU-'||k,'Technical fixture','pc05-stu-'||k||'@example.invalid');
  INSERT INTO partners(tenant_id,partner_code,legal_entity_name,brand_name,regional_territory,contact_name,contact_email) VALUES(t,'PC05-PRT-'||k,'Technical fixture','Fixture','Test','Fixture','pc05-prt-'||k||'@example.invalid');
  INSERT INTO cost_centers(tenant_id,code,name) VALUES(t,'PC05-CC-'||k,'Technical fixture');
 END LOOP;
 INSERT INTO specializations(code,name,description) VALUES('REF08-TECH','Technical fixture','Rollback only') RETURNING id INTO sp;
 INSERT INTO competency_levels(code,name,rank_order) VALUES('REF08-TECH','Technical fixture',999) RETURNING id INTO lev;
 INSERT INTO programs(code,name,specialization_id,competency_level_id,summary,duration_weeks,academic_credits,theory_hours,practical_hours,assessment_hours,tuition_fee) VALUES('REF08-TECH','Technical fixture',sp,lev,'Rollback only',1,1,1,1,1,10) RETURNING id INTO prog;
 INSERT INTO lab_templates(template_code,name,domain) VALUES('REF08-TECH','Technical fixture','defensive') RETURNING id INTO lab;
 INSERT INTO learning_modules(program_id,module_code,title,sequence_order) VALUES(prog,'REF08-TECH','Technical fixture',1) RETURNING id INTO modid;
 FOREACH t IN ARRAY ARRAY[ta,tb] LOOP
  k:=CASE WHEN t=ta THEN 'A' ELSE 'B' END;
  PERFORM set_config('app.tenant_id',t::text,true);
  INSERT INTO users(email,full_name,password_hash,is_active,mfa_enabled,default_tenant_id) VALUES('ref08-disabled-'||k||'@example.invalid','Disabled rollback-only FK fixture','NOT_A_VALID_PASSWORD_HASH',false,false,t) RETURNING id INTO actor;
  SELECT id INTO STRICT student FROM students WHERE tenant_id=t;
  SELECT id INTO STRICT partner FROM partners WHERE tenant_id=t;
  SELECT id INTO STRICT cost_center FROM cost_centers WHERE tenant_id=t;
  INSERT INTO public.cohorts(tenant_id,cohort_code,name,program_id,curriculum_version,start_date,end_date) VALUES(t,'REF08-COH-'||k,'Technical fixture',prog,'1.0',now(),now()+interval '1 day') RETURNING id INTO cohort;
INSERT INTO public.enrollments(tenant_id,enrollment_code,student_id,cohort_id,program_id,contracted_tuition,net_tuition) VALUES(t,'REF08-ENR-'||k,student,cohort,prog,10,10) RETURNING id INTO enrollment;
INSERT INTO public.invoices(tenant_id,invoice_number,enrollment_id,student_id,cohort_id,bill_to_name,subtotal_amount,total_amount,due_date) VALUES(t,'REF08-INV-'||k,enrollment,student,cohort,'Technical fixture',10,10,now()) RETURNING id INTO invoice;
INSERT INTO public.assessments(tenant_id,cohort_id,title,assessment_type) VALUES(t,cohort,'Technical fixture','quiz') RETURNING id INTO assessment;
INSERT INTO public.assessment_results(tenant_id,assessment_id,student_id,score,passed) VALUES(t,assessment,student,80,true) RETURNING id INTO ar;
INSERT INTO public.assessment_submissions(tenant_id,assessment_id,student_id,response_text) VALUES(t,assessment,student,'Technical fixture') RETURNING id INTO asub;
INSERT INTO public.competency_passports(tenant_id,student_id,competency_code,competency_name,verified_by_assessment_id,evidence_summary,verified_by) VALUES(t,student,'REF08-COMP','Technical fixture',assessment,'Rollback only',actor) RETURNING id INTO passport;
INSERT INTO public.graduation_records(tenant_id,student_id,enrollment_id,cohort_id,program_id,attendance_pct,final_score) VALUES(t,student,enrollment,cohort,prog,90,80) RETURNING id INTO graduation;
INSERT INTO public.certificates(tenant_id,certificate_number,verification_code,student_id,graduation_record_id,program_id,recipient_name,program_title,issued_by) VALUES(t,'REF08-CERT-'||k,'REF08-VERIFY-'||k,student,graduation,prog,'Technical fixture','Technical fixture',actor) RETURNING id INTO certificate;
INSERT INTO public.class_sessions(tenant_id,cohort_id,session_number,title,scheduled_start,scheduled_end) VALUES(t,cohort,1,'Technical fixture',now(),now()+interval '1 hour') RETURNING id INTO session;
INSERT INTO public.class_attendance(tenant_id,session_id,student_id,status) VALUES(t,session,student,'present') RETURNING id INTO attendance;
INSERT INTO public.class_costs(tenant_id,cohort_id,cost_center_id,cost_category,description) VALUES(t,cohort,cost_center,'other','Technical fixture') RETURNING id INTO classcost;
INSERT INTO public.lab_sessions(tenant_id,template_id,student_id,cohort_id,session_code,network_segment,ephemeral_token_hash,expires_at) VALUES(t,lab,student,cohort,'REF08-LAB-'||k,'isolated-fixture','disabled-fixture',now()+interval '1 hour') RETURNING id INTO labsession;
INSERT INTO public.learning_progress(tenant_id,student_id,module_id) VALUES(t,student,modid) RETURNING id INTO progress;
INSERT INTO public.lms_activities(tenant_id,cohort_id,title,kind,instructions,opens_at,closes_at,created_by) VALUES(t,cohort,'Technical fixture','exam','Rollback only',now(),now()+interval '1 hour',actor) RETURNING id INTO activity;
INSERT INTO public.lms_discussion(tenant_id,cohort_id,body,author_id) VALUES(t,cohort,'Technical fixture',actor) RETURNING id INTO discussion;
INSERT INTO public.lms_documents(tenant_id,cohort_id,title,filename,body,created_by) VALUES(t,cohort,'Technical fixture','fixture.txt','Rollback only',actor) RETURNING id INTO document;
INSERT INTO public.lms_media(tenant_id,cohort_id,title,filename,mime,bytes,digest,storage_key,created_by) VALUES(t,cohort,'Technical fixture','fixture.txt','text/plain',1,repeat('a',64),'REF08-TECH-'||k,actor) RETURNING id INTO media;
INSERT INTO public.lms_question_bank(tenant_id,category,difficulty,question,created_by) VALUES(t,'technical','basic','{}'::jsonb,actor) RETURNING id INTO question;
INSERT INTO public.lms_submissions(tenant_id,activity_id,student_id) VALUES(t,activity,student) RETURNING id INTO submission;
INSERT INTO public.lms_transcripts(tenant_id,enrollment_id,student_id,cohort_id,snapshot,digest,verification_code,created_by) VALUES(t,enrollment,student,cohort,'{}'::jsonb,repeat('a',64),'REF08-TRANS-'||k,actor) RETURNING id INTO transcript;
INSERT INTO public.partner_contracts(tenant_id,partner_id,contract_number,effective_date,expiry_date,revenue_share_scheme,revenue_share_rate) VALUES(t,partner,'REF08-CONTRACT-'||k,now(),now()+interval '1 year','percentage',10) RETURNING id INTO contract;
INSERT INTO public.partner_settlements(tenant_id,settlement_number,partner_id,cohort_id,period_code,eligible_collection_amount,scheme_applied,rate_applied,gross_share_amount,net_payable_amount) VALUES(t,'REF08-SETTLE-'||k,partner,cohort,'2026-11',10,'percentage',10,1,1) RETURNING id INTO settlement;
INSERT INTO public.refunds(tenant_id,refund_number,invoice_id,enrollment_id,refund_amount,reason,requested_by) VALUES(t,'REF08-REFUND-'||k,invoice,enrollment,1,'Rollback only',actor) RETURNING id INTO refund;
  IF t=tb THEN
   INSERT INTO enrollments(tenant_id,enrollment_code,student_id,cohort_id,program_id,contracted_tuition,net_tuition) VALUES(t,'REF08-ENR-B-UNCLAIMED',student,cohort,prog,10,10) RETURNING id INTO alt_enrollment;
  END IF;
  ids:=ids||jsonb_build_object(k,jsonb_build_object('cohorts',cohort,'enrollments',enrollment,'invoices',invoice,'assessments',assessment,'assessment_results',ar,'assessment_submissions',asub,'competency_passports',passport,'graduation_records',graduation,'certificates',certificate,'class_sessions',session,'class_attendance',attendance,'class_costs',classcost,'lab_sessions',labsession,'learning_progress',progress,'lms_activities',activity,'lms_discussion',discussion,'lms_documents',document,'lms_media',media,'lms_question_bank',question,'lms_submissions',submission,'lms_transcripts',transcript,'partner_contracts',contract,'partner_settlements',settlement,'refunds',refund,'students',student,'partners',partner,'cost_centers',cost_center));
 END LOOP;
 PERFORM set_config('app.tenant_id',ta::text,true);
 FOR x IN SELECT * FROM (VALUES ('assessment_results','assessment_id','assessments','cams_assessment_results_assessment_tenant_fk'),('assessment_results','student_id','students','cams_assessment_results_student_tenant_fk'),('assessment_submissions','assessment_id','assessments','cams_assessment_submissions_assessment_tenant_fk'),('assessment_submissions','student_id','students','cams_assessment_submissions_student_tenant_fk'),('assessments','cohort_id','cohorts','cams_assessments_cohort_tenant_fk'),('certificates','graduation_record_id','graduation_records','cams_certificates_graduation_record_tenant_fk'),('class_attendance','session_id','class_sessions','cams_class_attendance_session_tenant_fk'),('class_attendance','student_id','students','cams_class_attendance_student_tenant_fk'),('class_costs','cohort_id','cohorts','cams_class_costs_cohort_tenant_fk'),('class_costs','cost_center_id','cost_centers','cams_class_costs_cost_center_tenant_fk'),('class_sessions','cohort_id','cohorts','cams_class_sessions_cohort_tenant_fk'),('competency_passports','student_id','students','cams_competency_passports_student_tenant_fk'),('competency_passports','verified_by_assessment_id','assessments','cams_competency_passports_verified_by_assessment_tenant_fk'),('graduation_records','cohort_id','cohorts','cams_graduation_records_cohort_tenant_fk'),('graduation_records','enrollment_id','enrollments','cams_graduation_records_enrollment_tenant_fk'),('lab_sessions','cohort_id','cohorts','cams_lab_sessions_cohort_tenant_fk'),('lab_sessions','student_id','students','cams_lab_sessions_student_tenant_fk'),('learning_progress','student_id','students','cams_learning_progress_student_tenant_fk'),('lms_activities','cohort_id','cohorts','cams_lms_activities_cohort_tenant_fk'),('lms_discussion','cohort_id','cohorts','cams_lms_discussion_cohort_tenant_fk'),('lms_discussion','parent_id','lms_discussion','cams_lms_discussion_parent_tenant_fk'),('lms_documents','cohort_id','cohorts','cams_lms_documents_cohort_tenant_fk'),('lms_media','cohort_id','cohorts','cams_lms_media_cohort_tenant_fk'),('lms_media','previous_id','lms_media','cams_lms_media_previous_tenant_fk'),('lms_question_bank','previous_id','lms_question_bank','cams_lms_question_bank_previous_tenant_fk'),('lms_submissions','activity_id','lms_activities','cams_lms_submissions_activity_tenant_fk'),('lms_submissions','student_id','students','cams_lms_submissions_student_tenant_fk'),('lms_transcripts','cohort_id','cohorts','cams_lms_transcripts_cohort_tenant_fk'),('lms_transcripts','enrollment_id','enrollments','cams_lms_transcripts_enrollment_tenant_fk'),('lms_transcripts','student_id','students','cams_lms_transcripts_student_tenant_fk'),('partner_contracts','partner_id','partners','cams_partner_contracts_partner_tenant_fk'),('partner_settlements','cohort_id','cohorts','cams_partner_settlements_cohort_tenant_fk'),('partner_settlements','partner_id','partners','cams_partner_settlements_partner_tenant_fk'),('refunds','enrollment_id','enrollments','cams_refunds_enrollment_tenant_fk'),('refunds','invoice_id','invoices','cams_refunds_invoice_tenant_fk')) v(tab,col,target,expected) LOOP
  allowed:=false; cname:=null;
  target_id:=CASE WHEN x.tab='lms_transcripts' AND x.col='enrollment_id' THEN alt_enrollment ELSE (ids->'B'->>x.target)::uuid END;
  BEGIN
   EXECUTE format('UPDATE public.%I SET %I=$1 WHERE id=$2',x.tab,x.col) USING target_id,(ids->'A'->>x.tab)::uuid;
   GET DIAGNOSTICS n=ROW_COUNT; IF n<>1 THEN RAISE EXCEPTION 'expected one row, got %',n; END IF;
   allowed:=true;
   RAISE SQLSTATE 'PZ002' USING MESSAGE='rollback single mutation';
  EXCEPTION WHEN SQLSTATE 'PZ002' THEN NULL;
  WHEN foreign_key_violation OR insufficient_privilege OR check_violation OR unique_violation THEN GET STACKED DIAGNOSTICS cname=CONSTRAINT_NAME; allowed:=false;
  END;
  IF allowed OR cname IS DISTINCT FROM x.expected THEN RAISE EXCEPTION 'Expected FK %; actual %',x.expected,cname; END IF;
  results:=results||jsonb_build_object(x.tab||'.'||x.col,jsonb_build_object('allowed',allowed,'constraint',cname,'expected',x.expected));
 END LOOP;
 RAISE SQLSTATE 'PZ001' USING MESSAGE='rollback all fixtures';
 EXCEPTION WHEN SQLSTATE 'PZ001' THEN PERFORM set_config('cams.test_result',jsonb_build_object('same_tenant_inserts','PASS','cross_updates',results,'fixtures','ROLLED_BACK')::text,true); END;
END $t$;
