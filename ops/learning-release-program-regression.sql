-- Isolated acceptance only; verify Neon branch, runtime role and two synthetic tenant IDs.
-- Run as one transaction; all fixtures rolled back even on success.
DO $test$
DECLARE a uuid:='91000000-0000-4000-8000-000000000001'; b uuid:='91000000-0000-4000-8000-000000000002'; t uuid; k text; sp uuid; lev uuid; actor uuid; p uuid; c uuid; d uuid; m uuid; r uuid; d2 uuid; m2 uuid; ids jsonb:='{}'; res jsonb:='{}'; x record; n int; allowed boolean; err text;
BEGIN
 IF current_user<>'cams_staging_app' OR current_database()<>'camsrti' THEN RAISE EXCEPTION 'wrong role/database'; END IF;
 BEGIN
 INSERT INTO specializations(code,name,description) VALUES('PC02-TEST','Technical fixture','Rollback only') RETURNING id INTO sp;
 INSERT INTO competency_levels(code,name,rank_order) VALUES('PC02-TEST','Technical fixture',999) RETURNING id INTO lev;
 FOREACH t IN ARRAY ARRAY[a,b] LOOP
  k:=CASE WHEN t=a THEN 'A' ELSE 'B' END;
  PERFORM set_config('app.tenant_id',t::text,true);
  INSERT INTO users(email,full_name,password_hash,is_active,mfa_enabled,default_tenant_id) VALUES('pc02-'||k||'@example.invalid','Disabled rollback only FK fixture','NOT_A_VALID_PASSWORD_HASH',false,false,t) RETURNING id INTO actor;
  INSERT INTO programs(code,name,specialization_id,competency_level_id,summary,duration_weeks,academic_credits,theory_hours,practical_hours,assessment_hours,tuition_fee) VALUES('PC02-'||k,'Technical fixture',sp,lev,'Rollback only',1,1,1,1,1,10) RETURNING id INTO p;
  INSERT INTO cohorts(tenant_id,cohort_code,name,program_id,curriculum_version,start_date,end_date) VALUES(t,'PC02-'||k,'Technical fixture',p,'1.0',now(),now()+interval '1 day') RETURNING id INTO c;
  INSERT INTO learning_content_drafts(program_id,title,content_type,content_body,created_by) VALUES(p,'Technical fixture','lesson','Rollback only',actor) RETURNING id INTO d;
  INSERT INTO learning_modules(program_id,module_code,title,sequence_order) VALUES(p,'PC02-'||k,'Technical fixture',1) RETURNING id INTO m;
  INSERT INTO learning_releases(draft_id,cohort_id,module_id,published_by) VALUES(d,c,m,actor) RETURNING id INTO r;
  INSERT INTO learning_content_drafts(program_id,title,content_type,content_body,created_by) VALUES(p,'Unused technical fixture','lesson','Rollback only',actor) RETURNING id INTO d2;
  INSERT INTO learning_modules(program_id,module_code,title,sequence_order) VALUES(p,'PC02-UNUSED-'||k,'Technical fixture',2) RETURNING id INTO m2;
  ids:=ids||jsonb_build_object(k,jsonb_build_object('actor',actor,'program',p,'cohort',c,'release',r,'draft',d2,'module',m2));
 END LOOP;
 PERFORM set_config('app.tenant_id',a::text,true);
 SELECT count(*) INTO n FROM learning_releases; IF n<>1 THEN RAISE EXCEPTION 'tenant A read expected 1 got %',n; END IF;
 PERFORM set_config('app.tenant_id',b::text,true);
 SELECT count(*) INTO n FROM learning_releases; IF n<>1 THEN RAISE EXCEPTION 'tenant B read expected 1 got %',n; END IF;
 PERFORM set_config('app.tenant_id','',true);
 SELECT count(*) INTO n FROM learning_releases; IF n<>0 THEN RAISE EXCEPTION 'missing context leaked'; END IF;
 PERFORM set_config('app.tenant_id',a::text,true);
 FOR x IN SELECT * FROM (VALUES ('cross_cohort_update','cohort_id','cohort'),('wrong_program_draft_update','draft_id','draft'),('wrong_program_module_update','module_id','module')) v(label,col,target) LOOP
  allowed:=false; err:=null;
  BEGIN
   EXECUTE format('UPDATE learning_releases SET %I=$1 WHERE id=$2',x.col) USING (ids->'B'->>x.target)::uuid,(ids->'A'->>'release')::uuid;
   GET DIAGNOSTICS n=ROW_COUNT; allowed:=n=1;
   RAISE SQLSTATE 'PZ002' USING MESSAGE='rollback mutation';
  EXCEPTION WHEN SQLSTATE 'PZ002' THEN NULL; WHEN insufficient_privilege OR foreign_key_violation OR check_violation THEN GET STACKED DIAGNOSTICS err=RETURNED_SQLSTATE; END;
  res:=res||jsonb_build_object(x.label,jsonb_build_object('allowed',allowed,'sqlstate',err));
  IF allowed OR err IS DISTINCT FROM '42501' THEN RAISE EXCEPTION 'expected RLS rejection %',x.label; END IF;
 END LOOP;
 FOR x IN SELECT * FROM (VALUES ('cross_cohort_insert','B','A','A'),('wrong_program_draft_insert','A','B','A'),('wrong_program_module_insert','A','A','B'),('same_program_insert','A','A','A')) v(label,cohort_t,draft_t,module_t) LOOP
  allowed:=false; err:=null;
  BEGIN
   INSERT INTO learning_releases(draft_id,cohort_id,module_id,published_by) VALUES((ids->x.draft_t->>'draft')::uuid,(ids->x.cohort_t->>'cohort')::uuid,(ids->x.module_t->>'module')::uuid,(ids->'A'->>'actor')::uuid);
   allowed:=true; RAISE SQLSTATE 'PZ002' USING MESSAGE='rollback mutation';
  EXCEPTION WHEN SQLSTATE 'PZ002' THEN NULL; WHEN insufficient_privilege OR foreign_key_violation OR check_violation THEN GET STACKED DIAGNOSTICS err=RETURNED_SQLSTATE; END;
  res:=res||jsonb_build_object(x.label,jsonb_build_object('allowed',allowed,'sqlstate',err));
  IF x.label='same_program_insert' THEN IF NOT allowed THEN RAISE EXCEPTION 'same program insert rejected'; END IF;
  ELSE IF allowed OR err IS DISTINCT FROM '42501' THEN RAISE EXCEPTION 'expected RLS rejection %',x.label; END IF; END IF;
 END LOOP;
 RAISE SQLSTATE 'PZ001' USING MESSAGE='rollback all fixtures';
 EXCEPTION WHEN SQLSTATE 'PZ001' THEN PERFORM set_config('cams.test_result',jsonb_build_object('tenant_reads','PASS','missing_context','PASS','mutations',res,'fixtures','ROLLED_BACK')::text,true);
 END;
END $test$
