-- Isolated acceptance only; execute as cams_staging_app in a single transaction.
-- All fixture mutations roll back. Verify isolated branch identity before executing.
DO $test$
DECLARE a uuid; b uuid; org uuid; pa uuid; pb uuid; oa uuid; ob uuid; tr uuid; tb uuid; cert uuid; cert_b uuid; pc uuid; n int; blocked text; results jsonb:='{}';
BEGIN
 IF current_user<>'cams_staging_app' OR current_database()<>'camsrti' THEN RAISE EXCEPTION 'wrong rehearsal identity'; END IF;
 BEGIN
 INSERT INTO organizations(code,name,legal_name,org_type) VALUES('PC04-DEL','Technical fixture','Technical fixture','HQ') RETURNING id INTO org;
 INSERT INTO tenants(organization_id,slug,name) VALUES(org,'pc04-del-a','Fixture A') RETURNING id INTO a;
 INSERT INTO tenants(organization_id,slug,name) VALUES(org,'pc04-del-b','Fixture B') RETURNING id INTO b;
 PERFORM set_config('app.tenant_id',a::text,true);
 INSERT INTO partners(tenant_id,partner_code,legal_entity_name,brand_name,regional_territory,contact_name,contact_email) VALUES(a,'PC04-A','Fixture','Fixture','Test','Fixture','a@example.invalid') RETURNING id INTO pa;
 INSERT INTO regional_offices(tenant_id,office_code,name,province,city,address,partner_id) VALUES(a,'PC04-A','Fixture','Test','Test','Test',pa) RETURNING id INTO oa;
 INSERT INTO trainers(tenant_id,trainer_code,full_name,email,engagement_type) VALUES(a,'PC04-A','Fixture','a@example.invalid','external') RETURNING id INTO tr;
 INSERT INTO trainer_certifications(tenant_id,trainer_id,certification_name,issuing_body,issued_date,expiry_date) VALUES(a,tr,'Fixture','Fixture',now(),now()+interval '1 year') RETURNING id INTO cert;
 PERFORM set_config('app.tenant_id',b::text,true);
 INSERT INTO partners(tenant_id,partner_code,legal_entity_name,brand_name,regional_territory,contact_name,contact_email) VALUES(b,'PC04-B','Fixture','Fixture','Test','Fixture','b@example.invalid') RETURNING id INTO pb;
 INSERT INTO regional_offices(tenant_id,office_code,name,province,city,address,partner_id) VALUES(b,'PC04-B','Fixture','Test','Test','Test',pb) RETURNING id INTO ob;
 INSERT INTO trainers(tenant_id,trainer_code,full_name,email,engagement_type) VALUES(b,'PC04-B','Fixture','b@example.invalid','external') RETURNING id INTO tb;
 INSERT INTO trainer_certifications(tenant_id,trainer_id,certification_name,issuing_body,issued_date,expiry_date) VALUES(b,tb,'Fixture','Fixture',now(),now()+interval '1 year') RETURNING id INTO cert_b;
 PERFORM set_config('app.tenant_id',a::text,true);
 DELETE FROM partners WHERE id=pb; GET DIAGNOSTICS n=ROW_COUNT; IF n<>0 THEN RAISE EXCEPTION 'cross tenant delete allowed'; END IF;
 DELETE FROM trainers WHERE id=tb; GET DIAGNOSTICS n=ROW_COUNT; IF n<>0 THEN RAISE EXCEPTION 'cross trainer delete allowed'; END IF;
 DELETE FROM partners WHERE id=pa; GET DIAGNOSTICS n=ROW_COUNT; IF n<>1 THEN RAISE EXCEPTION 'own delete not performed'; END IF;
 SELECT count(*) INTO n FROM regional_offices WHERE id=oa AND tenant_id=a AND partner_id IS NULL; IF n<>1 THEN RAISE EXCEPTION 'SET NULL semantics broken'; END IF;
 DELETE FROM trainers WHERE id=tr; GET DIAGNOSTICS n=ROW_COUNT; IF n<>1 THEN RAISE EXCEPTION 'own trainer delete failed'; END IF;
 SELECT count(*) INTO n FROM trainer_certifications WHERE id=cert; IF n<>0 THEN RAISE EXCEPTION 'CASCADE semantics broken'; END IF;
 PERFORM set_config('app.tenant_id',b::text,true);
 SELECT count(*) INTO n FROM regional_offices WHERE id=ob AND partner_id=pb AND tenant_id=b; IF n<>1 THEN RAISE EXCEPTION 'foreign office changed'; END IF;
 SELECT count(*) INTO n FROM trainer_certifications WHERE id=cert_b AND trainer_id=tb; IF n<>1 THEN RAISE EXCEPTION 'foreign certification changed'; END IF;
 INSERT INTO partner_contracts(tenant_id,partner_id,contract_number,effective_date,expiry_date,revenue_share_scheme,revenue_share_rate) VALUES(b,pb,'PC04-RESTRICT',now(),now()+interval '1 year','eligible_net_collection_pct',10) RETURNING id INTO pc;
 blocked:=NULL;
 BEGIN DELETE FROM partners WHERE id=pb; EXCEPTION WHEN foreign_key_violation THEN GET STACKED DIAGNOSTICS blocked=CONSTRAINT_NAME; END;
 IF blocked IS NULL THEN RAISE EXCEPTION 'RESTRICT delete allowed'; END IF;
 SELECT count(*) INTO n FROM regional_offices WHERE id=ob AND partner_id=pb; IF n<>1 THEN RAISE EXCEPTION 'failed DELETE not atomic'; END IF;
 RAISE SQLSTATE 'PZ001' USING MESSAGE='rollback all fixtures';
 EXCEPTION WHEN SQLSTATE 'PZ001' THEN PERFORM set_config('cams.test_result',jsonb_build_object('set_null_only_reference','PASS','cascade_certification','PASS','restrict_partner_contract','PASS','restrict_constraint',blocked,'cross_partner_delete','DENIED','cross_trainer_delete','DENIED','foreign_office_unchanged','PASS','foreign_certification_unchanged','PASS','failed_delete_atomicity','PASS','fixtures','ROLLED_BACK')::text,true); END;
END $test$
