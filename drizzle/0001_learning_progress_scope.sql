CREATE UNIQUE INDEX IF NOT EXISTS uq_learning_progress_scope ON learning_progress (tenant_id, student_id, module_id);
