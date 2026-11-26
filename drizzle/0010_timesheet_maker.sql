ALTER TABLE trainer_timesheets ADD COLUMN IF NOT EXISTS submitted_by uuid REFERENCES users(id);
