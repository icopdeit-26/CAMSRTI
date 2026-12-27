-- Additive tenant-equality constraints; historical foreign keys remain intact.
ALTER TABLE public.students ADD CONSTRAINT cams_students_tenant_id_uq UNIQUE (tenant_id,id);
ALTER TABLE public.certificates ADD CONSTRAINT cams_certificate_student_tenant_fk FOREIGN KEY (tenant_id,student_id) REFERENCES public.students(tenant_id,id);
ALTER TABLE public.alumni_profiles ADD CONSTRAINT cams_alumni_student_tenant_fk FOREIGN KEY (tenant_id,student_id) REFERENCES public.students(tenant_id,id);
ALTER TABLE public.graduation_records ADD CONSTRAINT cams_graduation_student_tenant_fk FOREIGN KEY (tenant_id,student_id) REFERENCES public.students(tenant_id,id);
ALTER TABLE public.enrollments ADD CONSTRAINT cams_enrollment_student_tenant_fk FOREIGN KEY (tenant_id,student_id) REFERENCES public.students(tenant_id,id);
