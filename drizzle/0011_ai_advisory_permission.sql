-- No existing role grants are removed. New grant restricted to the Academy Director.
-- On clean installations seed/bootstrap supplies the same catalog.
INSERT INTO permissions(code,module_code,action) SELECT 'ai:advisory','M34','create' WHERE EXISTS (SELECT 1 FROM roles) ON CONFLICT(code) DO NOTHING;
INSERT INTO role_permissions(role_id,permission_id) SELECT r.id,p.id FROM roles r CROSS JOIN permissions p WHERE r.code='academy_director' AND p.code='ai:advisory' ON CONFLICT(role_id,permission_id) DO NOTHING;
