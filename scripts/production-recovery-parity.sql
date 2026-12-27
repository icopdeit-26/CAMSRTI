-- CAMSRTI PostgreSQL 16: read-only recovery metadata parity evidence.
-- Compare the same query on the verified source and isolated restored database.
-- Output contains counts and SHA-256 digests only; does not certify data recovery.
WITH relations AS (
  SELECT c.*, n.nspname FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
  WHERE n.nspname='public' AND c.relkind IN ('r','p','v','m','S','f')
), inventory(category, item) AS (
  SELECT 'relations', jsonb_build_array(relname,relkind,relrowsecurity,relforcerowsecurity,
    pg_get_userbyid(relowner),relpersistence,relreplident)::text FROM relations
  UNION ALL
  SELECT 'relation_acl', jsonb_build_array(c.relname,CASE WHEN a.grantee=0 THEN 'PUBLIC' ELSE pg_get_userbyid(a.grantee) END,
    pg_get_userbyid(a.grantor),a.privilege_type,a.is_grantable)::text
  FROM relations c CROSS JOIN LATERAL aclexplode(COALESCE(c.relacl,acldefault(
    CASE WHEN c.relkind='S' THEN 'S'::"char" ELSE 'r'::"char" END,c.relowner))) a
  UNION ALL
  SELECT 'columns', jsonb_build_array(c.relname,a.attnum,a.attname,format_type(a.atttypid,a.atttypmod),
    a.attnotnull,a.attidentity,a.attgenerated,COALESCE(pg_get_expr(d.adbin,d.adrelid),''))::text
  FROM relations c JOIN pg_attribute a ON a.attrelid=c.oid
  LEFT JOIN pg_attrdef d ON d.adrelid=a.attrelid AND d.adnum=a.attnum
  WHERE c.relkind<>'S' AND a.attnum>0 AND NOT a.attisdropped
  UNION ALL
  SELECT 'column_acl',jsonb_build_array(c.relname,a.attname,
    CASE WHEN x.grantee=0 THEN 'PUBLIC' ELSE pg_get_userbyid(x.grantee) END,
    pg_get_userbyid(x.grantor),x.privilege_type,x.is_grantable)::text
  FROM relations c JOIN pg_attribute a ON a.attrelid=c.oid
  CROSS JOIN LATERAL aclexplode(a.attacl) x WHERE a.attnum>0 AND NOT a.attisdropped
  UNION ALL
  SELECT 'constraints',jsonb_build_array(c.relname,t.conname,t.contype,pg_get_constraintdef(t.oid),t.convalidated)::text
  FROM pg_constraint t JOIN relations c ON c.oid=t.conrelid
  UNION ALL
  SELECT 'indexes',jsonb_build_array(c.relname,i.relname,pg_get_indexdef(i.oid),x.indisvalid,x.indisready)::text
  FROM pg_index x JOIN relations c ON c.oid=x.indrelid JOIN pg_class i ON i.oid=x.indexrelid
  UNION ALL
  SELECT 'policies',jsonb_build_array(tablename,policyname,permissive,
    ARRAY(SELECT r::text FROM unnest(roles) r ORDER BY r::text COLLATE "C"),cmd,qual,with_check)::text
  FROM pg_policies WHERE schemaname='public'
  UNION ALL
  SELECT 'triggers',jsonb_build_array(c.relname,t.tgname,pg_get_triggerdef(t.oid),t.tgenabled)::text
  FROM pg_trigger t JOIN relations c ON c.oid=t.tgrelid WHERE NOT t.tgisinternal
  UNION ALL
  SELECT 'functions',jsonb_build_array(p.proname,pg_get_function_identity_arguments(p.oid),pg_get_functiondef(p.oid),
    pg_get_userbyid(p.proowner),p.prosecdef)::text
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.prokind IN ('f','p','w')
  UNION ALL
  SELECT 'function_acl',jsonb_build_array(p.proname,pg_get_function_identity_arguments(p.oid),
    CASE WHEN a.grantee=0 THEN 'PUBLIC' ELSE pg_get_userbyid(a.grantee) END,
    pg_get_userbyid(a.grantor),a.privilege_type,a.is_grantable)::text
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  CROSS JOIN LATERAL aclexplode(COALESCE(p.proacl,acldefault('f'::"char",p.proowner))) a
  WHERE n.nspname='public' AND p.prokind IN ('f','p','w')
  UNION ALL
  SELECT 'views',jsonb_build_array(relname,pg_get_viewdef(oid,true))::text
  FROM relations WHERE relkind IN ('v','m')
  UNION ALL
  SELECT 'sequence_definitions',jsonb_build_array(c.relname,format_type(s.seqtypid,NULL),s.seqstart,
    s.seqincrement,s.seqmax,s.seqmin,s.seqcache,s.seqcycle)::text
  FROM pg_sequence s JOIN relations c ON s.seqrelid=c.oid
  UNION ALL
  SELECT 'public_schema_acl',jsonb_build_array(n.nspname,pg_get_userbyid(n.nspowner),
    CASE WHEN a.grantee=0 THEN 'PUBLIC' ELSE pg_get_userbyid(a.grantee) END,
    pg_get_userbyid(a.grantor),a.privilege_type,a.is_grantable)::text
  FROM pg_namespace n CROSS JOIN LATERAL aclexplode(COALESCE(n.nspacl,acldefault('n'::"char",n.nspowner))) a
  WHERE n.nspname='public'
  UNION ALL
  SELECT 'default_acl',jsonb_build_array(pg_get_userbyid(d.defaclrole),
    COALESCE(n.nspname,'<global>'),d.defaclobjtype,
    CASE WHEN a.grantee=0 THEN 'PUBLIC' ELSE pg_get_userbyid(a.grantee) END,
    pg_get_userbyid(a.grantor),a.privilege_type,a.is_grantable)::text
  FROM pg_default_acl d LEFT JOIN pg_namespace n ON n.oid=d.defaclnamespace
  CROSS JOIN LATERAL aclexplode(d.defaclacl) a
  WHERE d.defaclnamespace=0 OR n.nspname='public'
  UNION ALL
  SELECT 'database_acl',jsonb_build_array(pg_get_userbyid(d.datdba),
    CASE WHEN a.grantee=0 THEN 'PUBLIC' ELSE pg_get_userbyid(a.grantee) END,
    pg_get_userbyid(a.grantor),a.privilege_type,a.is_grantable)::text
  FROM pg_database d CROSS JOIN LATERAL aclexplode(COALESCE(d.datacl,acldefault('d'::"char",d.datdba))) a
  WHERE d.datname=current_database()
  UNION ALL
  SELECT 'cams_roles',jsonb_build_array(rolname,rolsuper,rolinherit,rolcreaterole,rolcreatedb,
    rolcanlogin,rolreplication,rolbypassrls,rolconnlimit)::text FROM pg_roles WHERE rolname LIKE 'cams\_%' ESCAPE '\'
  UNION ALL
  SELECT 'cams_role_memberships',jsonb_build_array(g.rolname,m.rolname,pg_get_userbyid(a.grantor),
    a.admin_option,a.inherit_option,a.set_option)::text
  FROM pg_auth_members a JOIN pg_roles g ON g.oid=a.roleid JOIN pg_roles m ON m.oid=a.member
  WHERE g.rolname LIKE 'cams\_%' ESCAPE '\' OR m.rolname LIKE 'cams\_%' ESCAPE '\'
), expected(category) AS (
  VALUES ('relations'),('relation_acl'),('columns'),('column_acl'),('constraints'),('indexes'),('policies'),
    ('triggers'),('functions'),('function_acl'),('views'),('sequence_definitions'),
    ('public_schema_acl'),('default_acl'),('database_acl'),('cams_roles'),('cams_role_memberships')
)
SELECT e.category, count(i.item) AS object_count,
  encode(sha256(convert_to(COALESCE(string_agg(i.item,E'\n' ORDER BY i.item COLLATE "C"),''),'UTF8')),'hex') AS fingerprint
FROM expected e LEFT JOIN inventory i ON i.category=e.category
GROUP BY e.category ORDER BY e.category COLLATE "C";
