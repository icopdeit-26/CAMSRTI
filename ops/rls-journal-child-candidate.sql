-- Isolated CI or acceptance branch only. Never apply directly to live staging.
ALTER TABLE journal_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE journal_entries FORCE ROW LEVEL SECURITY;
CREATE POLICY cams_journal_parent_scope ON journal_entries
 USING (tenant_id = NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE journal_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE journal_lines FORCE ROW LEVEL SECURITY;
CREATE POLICY cams_journal_line_scope ON journal_lines
 USING (EXISTS (SELECT 1 FROM journal_entries j WHERE j.id=journal_entry_id AND j.tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid))
 WITH CHECK (EXISTS (SELECT 1 FROM journal_entries j WHERE j.id=journal_entry_id AND j.tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid));
