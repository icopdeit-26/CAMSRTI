CREATE TABLE "approval_workflows" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"workflow_key" varchar(80) NOT NULL,
	"entity_type" varchar(80) NOT NULL,
	"entity_id" uuid NOT NULL,
	"current_stage" varchar(64) NOT NULL,
	"status" varchar(32) DEFAULT 'pending' NOT NULL,
	"requested_by" uuid NOT NULL,
	"amount" numeric(18, 2),
	"history" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "audit_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"sequence_number" integer NOT NULL,
	"tenant_id" uuid,
	"actor_user_id" uuid,
	"actor_role" varchar(80),
	"action" varchar(100) NOT NULL,
	"entity_type" varchar(80) NOT NULL,
	"entity_id" varchar(120),
	"correlation_id" varchar(100),
	"ip_address" varchar(64),
	"payload" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"previous_hash" varchar(64) NOT NULL,
	"event_hash" varchar(64) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "cost_centers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"code" varchar(50) NOT NULL,
	"name" varchar(180) NOT NULL,
	"regional_office_id" uuid,
	"status" varchar(32) DEFAULT 'active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "cost_centers_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "feature_flags" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"flag_key" varchar(100) NOT NULL,
	"name" varchar(180) NOT NULL,
	"description" text,
	"is_enabled" boolean DEFAULT false NOT NULL,
	"module_code" varchar(16),
	"updated_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "feature_flags_flag_key_unique" UNIQUE("flag_key")
);
--> statement-breakpoint
CREATE TABLE "organizations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" varchar(50) NOT NULL,
	"name" varchar(200) NOT NULL,
	"legal_name" varchar(250) NOT NULL,
	"org_type" varchar(50) NOT NULL,
	"parent_id" uuid,
	"tax_id" varchar(64),
	"country" varchar(64) DEFAULT 'Indonesia' NOT NULL,
	"province" varchar(100),
	"city" varchar(100),
	"address" text,
	"status" varchar(32) DEFAULT 'active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "organizations_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "partner_contracts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"partner_id" uuid NOT NULL,
	"contract_number" varchar(80) NOT NULL,
	"effective_date" timestamp with time zone NOT NULL,
	"expiry_date" timestamp with time zone NOT NULL,
	"revenue_share_scheme" varchar(50) NOT NULL,
	"revenue_share_rate" numeric(8, 4) NOT NULL,
	"fixed_fee_amount" numeric(18, 2) DEFAULT '0.00',
	"collection_mode" varchar(32) DEFAULT 'centralized' NOT NULL,
	"status" varchar(32) DEFAULT 'draft' NOT NULL,
	"approved_by" uuid,
	"approved_at" timestamp with time zone,
	"terms_summary" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "partner_contracts_contract_number_unique" UNIQUE("contract_number")
);
--> statement-breakpoint
CREATE TABLE "partners" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"partner_code" varchar(50) NOT NULL,
	"legal_entity_name" varchar(250) NOT NULL,
	"brand_name" varchar(200) NOT NULL,
	"classifications" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"regional_territory" varchar(120) NOT NULL,
	"authorized_services" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"sales_target_amount" numeric(18, 2) DEFAULT '0.00' NOT NULL,
	"operational_capacity" integer DEFAULT 0 NOT NULL,
	"compliance_status" varchar(32) DEFAULT 'pending_review' NOT NULL,
	"onboarding_status" varchar(32) DEFAULT 'applied' NOT NULL,
	"scorecard_rating" numeric(5, 2) DEFAULT '0.00',
	"contact_name" varchar(150) NOT NULL,
	"contact_email" varchar(180) NOT NULL,
	"contact_phone" varchar(50),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "partners_partner_code_unique" UNIQUE("partner_code")
);
--> statement-breakpoint
CREATE TABLE "permissions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" varchar(120) NOT NULL,
	"module_code" varchar(16) NOT NULL,
	"action" varchar(32) NOT NULL,
	"description" text,
	CONSTRAINT "permissions_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "regional_offices" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"partner_id" uuid,
	"office_code" varchar(50) NOT NULL,
	"name" varchar(200) NOT NULL,
	"province" varchar(100) NOT NULL,
	"city" varchar(100) NOT NULL,
	"address" text NOT NULL,
	"classroom_capacity" integer DEFAULT 30 NOT NULL,
	"lab_seats_capacity" integer DEFAULT 20 NOT NULL,
	"annual_budget" numeric(18, 2) DEFAULT '0.00' NOT NULL,
	"regional_sales_target" numeric(18, 2) DEFAULT '0.00' NOT NULL,
	"status" varchar(32) DEFAULT 'active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "regional_offices_office_code_unique" UNIQUE("office_code")
);
--> statement-breakpoint
CREATE TABLE "role_permissions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"role_id" uuid NOT NULL,
	"permission_id" uuid NOT NULL
);
--> statement-breakpoint
CREATE TABLE "roles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" varchar(80) NOT NULL,
	"name" varchar(150) NOT NULL,
	"portal_key" varchar(64) NOT NULL,
	"is_privileged" boolean DEFAULT false NOT NULL,
	"can_approve_finance" boolean DEFAULT false NOT NULL,
	"approval_authority_limit" numeric(18, 2) DEFAULT '0.00' NOT NULL,
	"description" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "roles_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "tenant_memberships" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"tenant_id" uuid NOT NULL,
	"role_id" uuid NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tenants" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"slug" varchar(80) NOT NULL,
	"name" varchar(200) NOT NULL,
	"is_headquarters" boolean DEFAULT false NOT NULL,
	"region_code" varchar(32) DEFAULT 'NAT' NOT NULL,
	"status" varchar(32) DEFAULT 'active' NOT NULL,
	"settings" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "tenants_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "user_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"tenant_id" uuid NOT NULL,
	"token_hash" varchar(128) NOT NULL,
	"mfa_verified" boolean DEFAULT false NOT NULL,
	"ip_address" varchar(64),
	"user_agent" text,
	"expires_at" timestamp with time zone NOT NULL,
	"revoked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_sessions_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" varchar(180) NOT NULL,
	"full_name" varchar(200) NOT NULL,
	"password_hash" text NOT NULL,
	"phone" varchar(50),
	"is_active" boolean DEFAULT true NOT NULL,
	"mfa_enabled" boolean DEFAULT false NOT NULL,
	"mfa_secret" text,
	"default_tenant_id" uuid,
	"last_login_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "admission_applications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"application_number" varchar(50) NOT NULL,
	"lead_id" uuid,
	"applicant_name" varchar(200) NOT NULL,
	"applicant_email" varchar(180) NOT NULL,
	"applicant_phone" varchar(50) NOT NULL,
	"program_code" varchar(32) NOT NULL,
	"education_background" varchar(150),
	"prior_experience_years" integer DEFAULT 0 NOT NULL,
	"placement_test_score" numeric(6, 2),
	"documents_verified" varchar(24) DEFAULT 'pending' NOT NULL,
	"status" varchar(32) DEFAULT 'submitted' NOT NULL,
	"reviewed_by" uuid,
	"reviewed_at" timestamp with time zone,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "admission_applications_application_number_unique" UNIQUE("application_number")
);
--> statement-breakpoint
CREATE TABLE "campaigns" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"code" varchar(64) NOT NULL,
	"name" varchar(200) NOT NULL,
	"channel" varchar(64) NOT NULL,
	"utm_source" varchar(100),
	"utm_medium" varchar(100),
	"utm_campaign" varchar(100),
	"budget_amount" numeric(18, 2) DEFAULT '0.00' NOT NULL,
	"spent_amount" numeric(18, 2) DEFAULT '0.00' NOT NULL,
	"status" varchar(32) DEFAULT 'active' NOT NULL,
	"start_date" timestamp with time zone,
	"end_date" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "campaigns_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "commission_rules" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"rule_code" varchar(50) NOT NULL,
	"name" varchar(180) NOT NULL,
	"commission_type" varchar(32) NOT NULL,
	"rate" numeric(10, 4) NOT NULL,
	"effective_date" timestamp with time zone NOT NULL,
	"is_active" varchar(16) DEFAULT 'active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "commission_rules_rule_code_unique" UNIQUE("rule_code")
);
--> statement-breakpoint
CREATE TABLE "leads" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"lead_code" varchar(50) NOT NULL,
	"full_name" varchar(200) NOT NULL,
	"email" varchar(180) NOT NULL,
	"phone" varchar(50) NOT NULL,
	"organization_name" varchar(200),
	"lead_type" varchar(32) DEFAULT 'individual' NOT NULL,
	"interested_program_code" varchar(32),
	"source" varchar(64) DEFAULT 'website' NOT NULL,
	"campaign_id" uuid,
	"referral_partner_id" uuid,
	"assigned_sales_user_id" uuid,
	"score" integer DEFAULT 0 NOT NULL,
	"stage" varchar(32) DEFAULT 'new' NOT NULL,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "leads_lead_code_unique" UNIQUE("lead_code")
);
--> statement-breakpoint
CREATE TABLE "class_attendance" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"session_id" uuid NOT NULL,
	"student_id" uuid NOT NULL,
	"status" varchar(24) NOT NULL,
	"recorded_by" uuid,
	"recorded_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "class_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"cohort_id" uuid NOT NULL,
	"session_number" integer NOT NULL,
	"title" varchar(220) NOT NULL,
	"scheduled_start" timestamp with time zone NOT NULL,
	"scheduled_end" timestamp with time zone NOT NULL,
	"delivery_mode" varchar(32) DEFAULT 'hybrid' NOT NULL,
	"status" varchar(32) DEFAULT 'scheduled' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "cohorts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"cohort_code" varchar(50) NOT NULL,
	"name" varchar(200) NOT NULL,
	"program_id" uuid NOT NULL,
	"curriculum_version" varchar(32) NOT NULL,
	"regional_office_id" uuid,
	"start_date" timestamp with time zone NOT NULL,
	"end_date" timestamp with time zone NOT NULL,
	"min_enrollment" integer DEFAULT 10 NOT NULL,
	"max_capacity" integer DEFAULT 25 NOT NULL,
	"delivery_method" varchar(32) DEFAULT 'hybrid' NOT NULL,
	"approved_budget_amount" numeric(18, 2) DEFAULT '0.00' NOT NULL,
	"status" varchar(32) DEFAULT 'proposed' NOT NULL,
	"approved_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "cohorts_cohort_code_unique" UNIQUE("cohort_code")
);
--> statement-breakpoint
CREATE TABLE "competency_levels" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" varchar(32) NOT NULL,
	"name" varchar(100) NOT NULL,
	"rank_order" integer NOT NULL,
	CONSTRAINT "competency_levels_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "curriculum_versions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"program_id" uuid NOT NULL,
	"version" varchar(32) NOT NULL,
	"syllabus_summary" text NOT NULL,
	"modules" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"status" varchar(32) DEFAULT 'approved' NOT NULL,
	"approved_by" uuid,
	"approved_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "enrollments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"enrollment_code" varchar(50) NOT NULL,
	"student_id" uuid NOT NULL,
	"cohort_id" uuid NOT NULL,
	"program_id" uuid NOT NULL,
	"admission_application_id" uuid,
	"contracted_tuition" numeric(18, 2) NOT NULL,
	"discount_amount" numeric(18, 2) DEFAULT '0.00' NOT NULL,
	"net_tuition" numeric(18, 2) NOT NULL,
	"payment_status" varchar(32) DEFAULT 'unpaid' NOT NULL,
	"status" varchar(32) DEFAULT 'pending_payment' NOT NULL,
	"attendance_pct" numeric(5, 2) DEFAULT '0.00' NOT NULL,
	"final_score" numeric(5, 2),
	"enrolled_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "enrollments_enrollment_code_unique" UNIQUE("enrollment_code")
);
--> statement-breakpoint
CREATE TABLE "programs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" varchar(32) NOT NULL,
	"name" varchar(220) NOT NULL,
	"specialization_id" uuid NOT NULL,
	"competency_level_id" uuid NOT NULL,
	"current_version" varchar(32) DEFAULT '1.0.0' NOT NULL,
	"summary" text NOT NULL,
	"prerequisites" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"learning_objectives" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"required_competencies" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"duration_weeks" integer NOT NULL,
	"academic_credits" numeric(6, 2) NOT NULL,
	"theory_hours" integer NOT NULL,
	"practical_hours" integer NOT NULL,
	"assessment_hours" integer NOT NULL,
	"min_attendance_pct" numeric(5, 2) DEFAULT '80.00' NOT NULL,
	"min_competency_score" numeric(5, 2) DEFAULT '75.00' NOT NULL,
	"requires_capstone" boolean DEFAULT true NOT NULL,
	"delivery_methods" jsonb DEFAULT '["hybrid"]'::jsonb NOT NULL,
	"tuition_fee" numeric(18, 2) NOT NULL,
	"currency" varchar(8) DEFAULT 'IDR' NOT NULL,
	"trainer_requirements" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"lab_requirements" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"status" varchar(32) DEFAULT 'published' NOT NULL,
	"approved_by" uuid,
	"approved_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "programs_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "specializations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" varchar(32) NOT NULL,
	"name" varchar(150) NOT NULL,
	"description" text NOT NULL,
	"display_order" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "specializations_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "students" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"user_id" uuid,
	"student_number" varchar(50) NOT NULL,
	"full_name" varchar(200) NOT NULL,
	"email" varchar(180) NOT NULL,
	"phone" varchar(50),
	"academic_status" varchar(32) DEFAULT 'active' NOT NULL,
	"employer_consent_granted" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "students_student_number_unique" UNIQUE("student_number")
);
--> statement-breakpoint
CREATE TABLE "trainer_assignments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"assignment_code" varchar(64) NOT NULL,
	"cohort_id" uuid NOT NULL,
	"program_id" uuid NOT NULL,
	"curriculum_version" varchar(32) NOT NULL,
	"trainer_id" uuid NOT NULL,
	"role" varchar(64) NOT NULL,
	"start_at" timestamp with time zone NOT NULL,
	"end_at" timestamp with time zone NOT NULL,
	"planned_hours" numeric(8, 2) NOT NULL,
	"planned_mandays" numeric(8, 4) NOT NULL,
	"hours_per_manday" numeric(5, 2) DEFAULT '8.00' NOT NULL,
	"rate_card_id" uuid,
	"rate_card_snapshot" jsonb NOT NULL,
	"planned_fee" numeric(18, 2) NOT NULL,
	"status" varchar(32) DEFAULT 'draft' NOT NULL,
	"approved_by" uuid,
	"confirmed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "trainer_assignments_assignment_code_unique" UNIQUE("assignment_code")
);
--> statement-breakpoint
CREATE TABLE "trainer_certifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"trainer_id" uuid NOT NULL,
	"certification_name" varchar(200) NOT NULL,
	"issuing_body" varchar(150) NOT NULL,
	"credential_number" varchar(100),
	"issued_date" timestamp with time zone NOT NULL,
	"expiry_date" timestamp with time zone NOT NULL,
	"verification_status" varchar(32) DEFAULT 'verified' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "trainer_credit_ledger" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"trainer_id" uuid NOT NULL,
	"assignment_id" uuid,
	"timesheet_id" uuid,
	"idempotency_key" varchar(120) NOT NULL,
	"entry_type" varchar(24) NOT NULL,
	"reverses_entry_id" uuid,
	"credit_category" varchar(64) NOT NULL,
	"activity_quantity" numeric(10, 4) NOT NULL,
	"credit_weight" numeric(8, 4) NOT NULL,
	"multiplier" numeric(8, 4) DEFAULT '1.0000' NOT NULL,
	"approved_credits" numeric(12, 4) NOT NULL,
	"policy_version" varchar(32) DEFAULT '1.0' NOT NULL,
	"approved_by" uuid NOT NULL,
	"reason" text NOT NULL,
	"posted_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "trainer_credit_ledger_idempotency_key_unique" UNIQUE("idempotency_key")
);
--> statement-breakpoint
CREATE TABLE "trainer_evaluations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"trainer_id" uuid NOT NULL,
	"cohort_id" uuid,
	"evaluator_type" varchar(32) NOT NULL,
	"overall_score" numeric(4, 2) NOT NULL,
	"delivery_quality" numeric(4, 2) NOT NULL,
	"technical_depth" numeric(4, 2) NOT NULL,
	"comments" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "trainer_fee_calculations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"calculation_number" varchar(64) NOT NULL,
	"assignment_id" uuid NOT NULL,
	"trainer_id" uuid NOT NULL,
	"cohort_id" uuid NOT NULL,
	"compensation_model" varchar(40) NOT NULL,
	"approved_quantity" numeric(10, 4) NOT NULL,
	"approved_rate" numeric(18, 2) NOT NULL,
	"multiplier" numeric(8, 4) DEFAULT '1.0000' NOT NULL,
	"base_fee" numeric(18, 2) NOT NULL,
	"adjusted_fee" numeric(18, 2) NOT NULL,
	"allowance_amount" numeric(18, 2) DEFAULT '0.00' NOT NULL,
	"incentive_amount" numeric(18, 2) DEFAULT '0.00' NOT NULL,
	"reimbursement_amount" numeric(18, 2) DEFAULT '0.00' NOT NULL,
	"adjustment_amount" numeric(18, 2) DEFAULT '0.00' NOT NULL,
	"gross_fee" numeric(18, 2) NOT NULL,
	"taxable_amount" numeric(18, 2) NOT NULL,
	"withholding_tax" numeric(18, 2) DEFAULT '0.00' NOT NULL,
	"other_deductions" numeric(18, 2) DEFAULT '0.00' NOT NULL,
	"net_payable" numeric(18, 2) NOT NULL,
	"status" varchar(32) DEFAULT 'draft' NOT NULL,
	"submitted_by" uuid,
	"academic_verified_by" uuid,
	"timesheet_verified_by" uuid,
	"finance_verified_by" uuid,
	"approved_by" uuid,
	"dispute_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "trainer_fee_calculations_calculation_number_unique" UNIQUE("calculation_number")
);
--> statement-breakpoint
CREATE TABLE "trainer_payments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"payment_reference" varchar(80) NOT NULL,
	"idempotency_key" varchar(120) NOT NULL,
	"fee_calculation_id" uuid NOT NULL,
	"trainer_id" uuid NOT NULL,
	"amount_paid" numeric(18, 2) NOT NULL,
	"payment_method" varchar(40) DEFAULT 'bank_transfer' NOT NULL,
	"status" varchar(32) DEFAULT 'scheduled' NOT NULL,
	"paid_at" timestamp with time zone,
	"approved_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "trainer_payments_payment_reference_unique" UNIQUE("payment_reference"),
	CONSTRAINT "trainer_payments_idempotency_key_unique" UNIQUE("idempotency_key")
);
--> statement-breakpoint
CREATE TABLE "trainer_rate_cards" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"rate_card_code" varchar(64) NOT NULL,
	"trainer_grade" varchar(16) NOT NULL,
	"trainer_role" varchar(64) NOT NULL,
	"specialization" varchar(32) NOT NULL,
	"program_level" varchar(32) NOT NULL,
	"fee_unit" varchar(32) NOT NULL,
	"base_rate" numeric(18, 2) NOT NULL,
	"role_multiplier" numeric(8, 4) DEFAULT '1.0000' NOT NULL,
	"regional_adjustment" numeric(8, 4) DEFAULT '1.0000' NOT NULL,
	"complexity_adjustment" numeric(8, 4) DEFAULT '1.0000' NOT NULL,
	"currency" varchar(8) DEFAULT 'IDR' NOT NULL,
	"is_taxable" boolean DEFAULT true NOT NULL,
	"effective_date" timestamp with time zone NOT NULL,
	"expiry_date" timestamp with time zone,
	"status" varchar(32) DEFAULT 'approved' NOT NULL,
	"approved_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "trainer_rate_cards_rate_card_code_unique" UNIQUE("rate_card_code")
);
--> statement-breakpoint
CREATE TABLE "trainer_timesheets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"assignment_id" uuid NOT NULL,
	"trainer_id" uuid NOT NULL,
	"activity_type" varchar(50) NOT NULL,
	"work_date" timestamp with time zone NOT NULL,
	"raw_actual_hours" numeric(8, 2) NOT NULL,
	"eligible_hours" numeric(8, 2) NOT NULL,
	"computed_mandays" numeric(8, 4) NOT NULL,
	"rounding_rule" varchar(32) DEFAULT 'exact' NOT NULL,
	"evidence_notes" text,
	"status" varchar(32) DEFAULT 'submitted' NOT NULL,
	"verified_by" uuid,
	"verified_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "trainers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"user_id" uuid,
	"trainer_code" varchar(50) NOT NULL,
	"full_name" varchar(200) NOT NULL,
	"email" varchar(180) NOT NULL,
	"phone" varchar(50),
	"biography" text,
	"engagement_type" varchar(50) NOT NULL,
	"grade" varchar(16) DEFAULT 'T1' NOT NULL,
	"specializations" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"authorized_programs" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"authorized_levels" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"max_monthly_hours" numeric(6, 2) DEFAULT '120.00' NOT NULL,
	"bank_name" varchar(120),
	"bank_account_number" varchar(80),
	"bank_account_holder" varchar(180),
	"tax_id_npwp" varchar(64),
	"tax_withholding_rate" numeric(6, 4) DEFAULT '0.0250' NOT NULL,
	"status" varchar(32) DEFAULT 'active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "trainers_trainer_code_unique" UNIQUE("trainer_code")
);
--> statement-breakpoint
CREATE TABLE "assessment_results" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"assessment_id" uuid NOT NULL,
	"student_id" uuid NOT NULL,
	"score" numeric(6, 2) NOT NULL,
	"passed" boolean NOT NULL,
	"evidence_uri" text,
	"graded_by" uuid,
	"graded_at" timestamp with time zone DEFAULT now() NOT NULL,
	"feedback" text
);
--> statement-breakpoint
CREATE TABLE "assessments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"cohort_id" uuid NOT NULL,
	"title" varchar(220) NOT NULL,
	"assessment_type" varchar(32) NOT NULL,
	"max_score" numeric(6, 2) DEFAULT '100.00' NOT NULL,
	"passing_score" numeric(6, 2) DEFAULT '75.00' NOT NULL,
	"rubric" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"scheduled_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "competency_passports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"student_id" uuid NOT NULL,
	"competency_code" varchar(64) NOT NULL,
	"competency_name" varchar(200) NOT NULL,
	"verified_by_assessment_id" uuid NOT NULL,
	"evidence_summary" text NOT NULL,
	"verified_by" uuid NOT NULL,
	"verified_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "lab_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"template_id" uuid NOT NULL,
	"student_id" uuid NOT NULL,
	"cohort_id" uuid,
	"session_code" varchar(64) NOT NULL,
	"network_segment" varchar(80) NOT NULL,
	"egress_policy" varchar(64) DEFAULT 'deny_all_prod' NOT NULL,
	"ephemeral_token_hash" varchar(128) NOT NULL,
	"status" varchar(32) DEFAULT 'provisioned' NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"terminated_at" timestamp with time zone,
	"termination_reason" text,
	"estimated_cost" numeric(18, 2) DEFAULT '0.00' NOT NULL,
	CONSTRAINT "lab_sessions_session_code_unique" UNIQUE("session_code")
);
--> statement-breakpoint
CREATE TABLE "lab_templates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"template_code" varchar(64) NOT NULL,
	"name" varchar(200) NOT NULL,
	"domain" varchar(48) NOT NULL,
	"isolation_profile" varchar(64) DEFAULT 'vlan_isolated_no_egress' NOT NULL,
	"max_cpu_cores" integer DEFAULT 2 NOT NULL,
	"max_memory_mb" integer DEFAULT 4096 NOT NULL,
	"max_session_minutes" integer DEFAULT 180 NOT NULL,
	"hourly_cost_amount" numeric(12, 2) DEFAULT '25000.00' NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "lab_templates_template_code_unique" UNIQUE("template_code")
);
--> statement-breakpoint
CREATE TABLE "learning_modules" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"program_id" uuid NOT NULL,
	"module_code" varchar(50) NOT NULL,
	"title" varchar(220) NOT NULL,
	"sequence_order" integer NOT NULL,
	"prerequisite_module_id" uuid,
	"content_type" varchar(32) DEFAULT 'lesson' NOT NULL,
	"estimated_minutes" integer DEFAULT 60 NOT NULL,
	"content_body" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "learning_progress" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"student_id" uuid NOT NULL,
	"module_id" uuid NOT NULL,
	"status" varchar(24) DEFAULT 'not_started' NOT NULL,
	"progress_pct" integer DEFAULT 0 NOT NULL,
	"completed_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "accounting_periods" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"period_code" varchar(16) NOT NULL,
	"start_date" timestamp with time zone NOT NULL,
	"end_date" timestamp with time zone NOT NULL,
	"is_locked" boolean DEFAULT false NOT NULL,
	"closed_by" uuid,
	"closed_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "chart_of_accounts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"account_code" varchar(32) NOT NULL,
	"account_name" varchar(180) NOT NULL,
	"account_type" varchar(32) NOT NULL,
	"normal_balance" varchar(16) NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	CONSTRAINT "chart_of_accounts_account_code_unique" UNIQUE("account_code")
);
--> statement-breakpoint
CREATE TABLE "class_costs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"cohort_id" uuid NOT NULL,
	"cost_center_id" uuid,
	"cost_category" varchar(48) NOT NULL,
	"description" varchar(240) NOT NULL,
	"planned_amount" numeric(18, 2) DEFAULT '0.00' NOT NULL,
	"actual_amount" numeric(18, 2) DEFAULT '0.00' NOT NULL,
	"source_reference" varchar(120),
	"recorded_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "integration_outbox" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"target_system" varchar(64) NOT NULL,
	"event_type" varchar(80) NOT NULL,
	"idempotency_key" varchar(120) NOT NULL,
	"payload" jsonb NOT NULL,
	"status" varchar(32) DEFAULT 'pending' NOT NULL,
	"external_reference" varchar(120),
	"reconciliation_status" varchar(32) DEFAULT 'unreconciled' NOT NULL,
	"last_error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"processed_at" timestamp with time zone,
	CONSTRAINT "integration_outbox_idempotency_key_unique" UNIQUE("idempotency_key")
);
--> statement-breakpoint
CREATE TABLE "invoices" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"invoice_number" varchar(64) NOT NULL,
	"enrollment_id" uuid,
	"student_id" uuid,
	"cohort_id" uuid,
	"bill_to_name" varchar(200) NOT NULL,
	"invoice_type" varchar(32) DEFAULT 'student_tuition' NOT NULL,
	"subtotal_amount" numeric(18, 2) NOT NULL,
	"discount_amount" numeric(18, 2) DEFAULT '0.00' NOT NULL,
	"tax_amount" numeric(18, 2) DEFAULT '0.00' NOT NULL,
	"total_amount" numeric(18, 2) NOT NULL,
	"paid_amount" numeric(18, 2) DEFAULT '0.00' NOT NULL,
	"currency" varchar(8) DEFAULT 'IDR' NOT NULL,
	"invoice_status" varchar(32) DEFAULT 'issued' NOT NULL,
	"revenue_recognition_status" varchar(32) DEFAULT 'deferred' NOT NULL,
	"due_date" timestamp with time zone NOT NULL,
	"issued_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "invoices_invoice_number_unique" UNIQUE("invoice_number")
);
--> statement-breakpoint
CREATE TABLE "journal_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"journal_number" varchar(64) NOT NULL,
	"period_code" varchar(16) NOT NULL,
	"entry_date" timestamp with time zone DEFAULT now() NOT NULL,
	"source_type" varchar(64) NOT NULL,
	"source_id" uuid,
	"reverses_journal_id" uuid,
	"description" text NOT NULL,
	"total_debit" numeric(18, 2) NOT NULL,
	"total_credit" numeric(18, 2) NOT NULL,
	"status" varchar(24) DEFAULT 'posted' NOT NULL,
	"created_by" uuid NOT NULL,
	"approved_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "journal_entries_journal_number_unique" UNIQUE("journal_number")
);
--> statement-breakpoint
CREATE TABLE "journal_lines" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"journal_entry_id" uuid NOT NULL,
	"account_code" varchar(32) NOT NULL,
	"cost_center_id" uuid,
	"debit_amount" numeric(18, 2) DEFAULT '0.00' NOT NULL,
	"credit_amount" numeric(18, 2) DEFAULT '0.00' NOT NULL,
	"memo" varchar(250)
);
--> statement-breakpoint
CREATE TABLE "partner_settlements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"settlement_number" varchar(64) NOT NULL,
	"partner_id" uuid NOT NULL,
	"cohort_id" uuid,
	"period_code" varchar(16) NOT NULL,
	"eligible_collection_amount" numeric(18, 2) NOT NULL,
	"scheme_applied" varchar(50) NOT NULL,
	"rate_applied" numeric(8, 4) NOT NULL,
	"gross_share_amount" numeric(18, 2) NOT NULL,
	"adjustment_amount" numeric(18, 2) DEFAULT '0.00' NOT NULL,
	"net_payable_amount" numeric(18, 2) NOT NULL,
	"status" varchar(32) DEFAULT 'calculated' NOT NULL,
	"approved_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "partner_settlements_settlement_number_unique" UNIQUE("settlement_number")
);
--> statement-breakpoint
CREATE TABLE "payments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"payment_number" varchar(64) NOT NULL,
	"idempotency_key" varchar(120) NOT NULL,
	"invoice_id" uuid NOT NULL,
	"amount" numeric(18, 2) NOT NULL,
	"payment_channel" varchar(50) DEFAULT 'bank_transfer' NOT NULL,
	"external_reference" varchar(120),
	"status" varchar(32) DEFAULT 'verified' NOT NULL,
	"verified_by" uuid,
	"paid_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "payments_payment_number_unique" UNIQUE("payment_number"),
	CONSTRAINT "payments_idempotency_key_unique" UNIQUE("idempotency_key")
);
--> statement-breakpoint
CREATE TABLE "refunds" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"refund_number" varchar(64) NOT NULL,
	"invoice_id" uuid NOT NULL,
	"enrollment_id" uuid,
	"refund_amount" numeric(18, 2) NOT NULL,
	"reason" text NOT NULL,
	"status" varchar(32) DEFAULT 'requested' NOT NULL,
	"requested_by" uuid NOT NULL,
	"approved_by" uuid,
	"processed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "refunds_refund_number_unique" UNIQUE("refund_number")
);
--> statement-breakpoint
CREATE TABLE "alumni_profiles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"student_id" uuid NOT NULL,
	"graduation_year" varchar(8) NOT NULL,
	"current_employer" varchar(200),
	"current_role" varchar(180),
	"employment_status" varchar(40) DEFAULT 'seeking' NOT NULL,
	"open_to_mentoring" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "alumni_profiles_student_id_unique" UNIQUE("student_id")
);
--> statement-breakpoint
CREATE TABLE "certificates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"certificate_number" varchar(80) NOT NULL,
	"verification_code" varchar(64) NOT NULL,
	"student_id" uuid NOT NULL,
	"graduation_record_id" uuid,
	"program_id" uuid NOT NULL,
	"issuer_type" varchar(32) DEFAULT 'rti_internal' NOT NULL,
	"issuer_name" varchar(180) DEFAULT 'RTI Institute' NOT NULL,
	"recipient_name" varchar(200) NOT NULL,
	"program_title" varchar(220) NOT NULL,
	"issued_at" timestamp with time zone DEFAULT now() NOT NULL,
	"issued_by" uuid NOT NULL,
	"status" varchar(24) DEFAULT 'valid' NOT NULL,
	"revocation_reason" text,
	"revoked_at" timestamp with time zone,
	CONSTRAINT "certificates_certificate_number_unique" UNIQUE("certificate_number"),
	CONSTRAINT "certificates_verification_code_unique" UNIQUE("verification_code")
);
--> statement-breakpoint
CREATE TABLE "employers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_name" varchar(200) NOT NULL,
	"industry" varchar(120) NOT NULL,
	"contact_email" varchar(180) NOT NULL,
	"verified" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "graduation_records" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"student_id" uuid NOT NULL,
	"enrollment_id" uuid NOT NULL,
	"cohort_id" uuid NOT NULL,
	"program_id" uuid NOT NULL,
	"attendance_pct" numeric(5, 2) NOT NULL,
	"final_score" numeric(5, 2) NOT NULL,
	"capstone_passed" boolean DEFAULT false NOT NULL,
	"tuition_cleared" boolean DEFAULT false NOT NULL,
	"eligibility_status" varchar(32) DEFAULT 'eligible' NOT NULL,
	"approved_by" uuid,
	"graduated_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "job_vacancies" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"employer_id" uuid NOT NULL,
	"title" varchar(200) NOT NULL,
	"specialization_track" varchar(32) NOT NULL,
	"location" varchar(120) NOT NULL,
	"employment_type" varchar(40) DEFAULT 'full_time' NOT NULL,
	"status" varchar(24) DEFAULT 'open' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "notifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid,
	"recipient_user_id" uuid NOT NULL,
	"channel" varchar(32) DEFAULT 'in_app' NOT NULL,
	"event_type" varchar(64) NOT NULL,
	"title" varchar(200) NOT NULL,
	"body" text NOT NULL,
	"is_read" boolean DEFAULT false NOT NULL,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "quality_findings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"finding_code" varchar(64) NOT NULL,
	"category" varchar(48) NOT NULL,
	"severity" varchar(24) DEFAULT 'medium' NOT NULL,
	"summary" text NOT NULL,
	"root_cause" text,
	"corrective_action" text,
	"status" varchar(32) DEFAULT 'open' NOT NULL,
	"reported_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "quality_findings_finding_code_unique" UNIQUE("finding_code")
);
--> statement-breakpoint
ALTER TABLE "approval_workflows" ADD CONSTRAINT "approval_workflows_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "approval_workflows" ADD CONSTRAINT "approval_workflows_requested_by_users_id_fk" FOREIGN KEY ("requested_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_events" ADD CONSTRAINT "audit_events_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cost_centers" ADD CONSTRAINT "cost_centers_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cost_centers" ADD CONSTRAINT "cost_centers_regional_office_id_regional_offices_id_fk" FOREIGN KEY ("regional_office_id") REFERENCES "public"."regional_offices"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "partner_contracts" ADD CONSTRAINT "partner_contracts_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "partner_contracts" ADD CONSTRAINT "partner_contracts_partner_id_partners_id_fk" FOREIGN KEY ("partner_id") REFERENCES "public"."partners"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "partners" ADD CONSTRAINT "partners_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "regional_offices" ADD CONSTRAINT "regional_offices_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "regional_offices" ADD CONSTRAINT "regional_offices_partner_id_partners_id_fk" FOREIGN KEY ("partner_id") REFERENCES "public"."partners"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_role_id_roles_id_fk" FOREIGN KEY ("role_id") REFERENCES "public"."roles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_permission_id_permissions_id_fk" FOREIGN KEY ("permission_id") REFERENCES "public"."permissions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tenant_memberships" ADD CONSTRAINT "tenant_memberships_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tenant_memberships" ADD CONSTRAINT "tenant_memberships_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tenant_memberships" ADD CONSTRAINT "tenant_memberships_role_id_roles_id_fk" FOREIGN KEY ("role_id") REFERENCES "public"."roles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tenants" ADD CONSTRAINT "tenants_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_sessions" ADD CONSTRAINT "user_sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_sessions" ADD CONSTRAINT "user_sessions_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_default_tenant_id_tenants_id_fk" FOREIGN KEY ("default_tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "admission_applications" ADD CONSTRAINT "admission_applications_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "admission_applications" ADD CONSTRAINT "admission_applications_lead_id_leads_id_fk" FOREIGN KEY ("lead_id") REFERENCES "public"."leads"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "admission_applications" ADD CONSTRAINT "admission_applications_reviewed_by_users_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "campaigns" ADD CONSTRAINT "campaigns_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commission_rules" ADD CONSTRAINT "commission_rules_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leads" ADD CONSTRAINT "leads_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leads" ADD CONSTRAINT "leads_campaign_id_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leads" ADD CONSTRAINT "leads_referral_partner_id_partners_id_fk" FOREIGN KEY ("referral_partner_id") REFERENCES "public"."partners"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leads" ADD CONSTRAINT "leads_assigned_sales_user_id_users_id_fk" FOREIGN KEY ("assigned_sales_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "class_attendance" ADD CONSTRAINT "class_attendance_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "class_attendance" ADD CONSTRAINT "class_attendance_session_id_class_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."class_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "class_attendance" ADD CONSTRAINT "class_attendance_student_id_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "class_attendance" ADD CONSTRAINT "class_attendance_recorded_by_users_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "class_sessions" ADD CONSTRAINT "class_sessions_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "class_sessions" ADD CONSTRAINT "class_sessions_cohort_id_cohorts_id_fk" FOREIGN KEY ("cohort_id") REFERENCES "public"."cohorts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cohorts" ADD CONSTRAINT "cohorts_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cohorts" ADD CONSTRAINT "cohorts_program_id_programs_id_fk" FOREIGN KEY ("program_id") REFERENCES "public"."programs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cohorts" ADD CONSTRAINT "cohorts_regional_office_id_regional_offices_id_fk" FOREIGN KEY ("regional_office_id") REFERENCES "public"."regional_offices"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "curriculum_versions" ADD CONSTRAINT "curriculum_versions_program_id_programs_id_fk" FOREIGN KEY ("program_id") REFERENCES "public"."programs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "enrollments" ADD CONSTRAINT "enrollments_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "enrollments" ADD CONSTRAINT "enrollments_student_id_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "enrollments" ADD CONSTRAINT "enrollments_cohort_id_cohorts_id_fk" FOREIGN KEY ("cohort_id") REFERENCES "public"."cohorts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "enrollments" ADD CONSTRAINT "enrollments_program_id_programs_id_fk" FOREIGN KEY ("program_id") REFERENCES "public"."programs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "enrollments" ADD CONSTRAINT "enrollments_admission_application_id_admission_applications_id_fk" FOREIGN KEY ("admission_application_id") REFERENCES "public"."admission_applications"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "programs" ADD CONSTRAINT "programs_specialization_id_specializations_id_fk" FOREIGN KEY ("specialization_id") REFERENCES "public"."specializations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "programs" ADD CONSTRAINT "programs_competency_level_id_competency_levels_id_fk" FOREIGN KEY ("competency_level_id") REFERENCES "public"."competency_levels"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "students" ADD CONSTRAINT "students_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "students" ADD CONSTRAINT "students_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trainer_assignments" ADD CONSTRAINT "trainer_assignments_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trainer_assignments" ADD CONSTRAINT "trainer_assignments_cohort_id_cohorts_id_fk" FOREIGN KEY ("cohort_id") REFERENCES "public"."cohorts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trainer_assignments" ADD CONSTRAINT "trainer_assignments_program_id_programs_id_fk" FOREIGN KEY ("program_id") REFERENCES "public"."programs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trainer_assignments" ADD CONSTRAINT "trainer_assignments_trainer_id_trainers_id_fk" FOREIGN KEY ("trainer_id") REFERENCES "public"."trainers"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trainer_assignments" ADD CONSTRAINT "trainer_assignments_rate_card_id_trainer_rate_cards_id_fk" FOREIGN KEY ("rate_card_id") REFERENCES "public"."trainer_rate_cards"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trainer_certifications" ADD CONSTRAINT "trainer_certifications_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trainer_certifications" ADD CONSTRAINT "trainer_certifications_trainer_id_trainers_id_fk" FOREIGN KEY ("trainer_id") REFERENCES "public"."trainers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trainer_credit_ledger" ADD CONSTRAINT "trainer_credit_ledger_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trainer_credit_ledger" ADD CONSTRAINT "trainer_credit_ledger_trainer_id_trainers_id_fk" FOREIGN KEY ("trainer_id") REFERENCES "public"."trainers"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trainer_credit_ledger" ADD CONSTRAINT "trainer_credit_ledger_assignment_id_trainer_assignments_id_fk" FOREIGN KEY ("assignment_id") REFERENCES "public"."trainer_assignments"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trainer_credit_ledger" ADD CONSTRAINT "trainer_credit_ledger_timesheet_id_trainer_timesheets_id_fk" FOREIGN KEY ("timesheet_id") REFERENCES "public"."trainer_timesheets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trainer_evaluations" ADD CONSTRAINT "trainer_evaluations_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trainer_evaluations" ADD CONSTRAINT "trainer_evaluations_trainer_id_trainers_id_fk" FOREIGN KEY ("trainer_id") REFERENCES "public"."trainers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trainer_evaluations" ADD CONSTRAINT "trainer_evaluations_cohort_id_cohorts_id_fk" FOREIGN KEY ("cohort_id") REFERENCES "public"."cohorts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trainer_fee_calculations" ADD CONSTRAINT "trainer_fee_calculations_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trainer_fee_calculations" ADD CONSTRAINT "trainer_fee_calculations_assignment_id_trainer_assignments_id_fk" FOREIGN KEY ("assignment_id") REFERENCES "public"."trainer_assignments"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trainer_fee_calculations" ADD CONSTRAINT "trainer_fee_calculations_trainer_id_trainers_id_fk" FOREIGN KEY ("trainer_id") REFERENCES "public"."trainers"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trainer_fee_calculations" ADD CONSTRAINT "trainer_fee_calculations_cohort_id_cohorts_id_fk" FOREIGN KEY ("cohort_id") REFERENCES "public"."cohorts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trainer_payments" ADD CONSTRAINT "trainer_payments_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trainer_payments" ADD CONSTRAINT "trainer_payments_fee_calculation_id_trainer_fee_calculations_id_fk" FOREIGN KEY ("fee_calculation_id") REFERENCES "public"."trainer_fee_calculations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trainer_payments" ADD CONSTRAINT "trainer_payments_trainer_id_trainers_id_fk" FOREIGN KEY ("trainer_id") REFERENCES "public"."trainers"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trainer_rate_cards" ADD CONSTRAINT "trainer_rate_cards_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trainer_timesheets" ADD CONSTRAINT "trainer_timesheets_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trainer_timesheets" ADD CONSTRAINT "trainer_timesheets_assignment_id_trainer_assignments_id_fk" FOREIGN KEY ("assignment_id") REFERENCES "public"."trainer_assignments"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trainer_timesheets" ADD CONSTRAINT "trainer_timesheets_trainer_id_trainers_id_fk" FOREIGN KEY ("trainer_id") REFERENCES "public"."trainers"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trainer_timesheets" ADD CONSTRAINT "trainer_timesheets_verified_by_users_id_fk" FOREIGN KEY ("verified_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trainers" ADD CONSTRAINT "trainers_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trainers" ADD CONSTRAINT "trainers_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assessment_results" ADD CONSTRAINT "assessment_results_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assessment_results" ADD CONSTRAINT "assessment_results_assessment_id_assessments_id_fk" FOREIGN KEY ("assessment_id") REFERENCES "public"."assessments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assessment_results" ADD CONSTRAINT "assessment_results_student_id_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assessment_results" ADD CONSTRAINT "assessment_results_graded_by_users_id_fk" FOREIGN KEY ("graded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assessments" ADD CONSTRAINT "assessments_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assessments" ADD CONSTRAINT "assessments_cohort_id_cohorts_id_fk" FOREIGN KEY ("cohort_id") REFERENCES "public"."cohorts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "competency_passports" ADD CONSTRAINT "competency_passports_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "competency_passports" ADD CONSTRAINT "competency_passports_student_id_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "competency_passports" ADD CONSTRAINT "competency_passports_verified_by_assessment_id_assessments_id_fk" FOREIGN KEY ("verified_by_assessment_id") REFERENCES "public"."assessments"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "competency_passports" ADD CONSTRAINT "competency_passports_verified_by_users_id_fk" FOREIGN KEY ("verified_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lab_sessions" ADD CONSTRAINT "lab_sessions_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lab_sessions" ADD CONSTRAINT "lab_sessions_template_id_lab_templates_id_fk" FOREIGN KEY ("template_id") REFERENCES "public"."lab_templates"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lab_sessions" ADD CONSTRAINT "lab_sessions_student_id_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lab_sessions" ADD CONSTRAINT "lab_sessions_cohort_id_cohorts_id_fk" FOREIGN KEY ("cohort_id") REFERENCES "public"."cohorts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "learning_modules" ADD CONSTRAINT "learning_modules_program_id_programs_id_fk" FOREIGN KEY ("program_id") REFERENCES "public"."programs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "learning_progress" ADD CONSTRAINT "learning_progress_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "learning_progress" ADD CONSTRAINT "learning_progress_student_id_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "learning_progress" ADD CONSTRAINT "learning_progress_module_id_learning_modules_id_fk" FOREIGN KEY ("module_id") REFERENCES "public"."learning_modules"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "accounting_periods" ADD CONSTRAINT "accounting_periods_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "class_costs" ADD CONSTRAINT "class_costs_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "class_costs" ADD CONSTRAINT "class_costs_cohort_id_cohorts_id_fk" FOREIGN KEY ("cohort_id") REFERENCES "public"."cohorts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "class_costs" ADD CONSTRAINT "class_costs_cost_center_id_cost_centers_id_fk" FOREIGN KEY ("cost_center_id") REFERENCES "public"."cost_centers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "integration_outbox" ADD CONSTRAINT "integration_outbox_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_enrollment_id_enrollments_id_fk" FOREIGN KEY ("enrollment_id") REFERENCES "public"."enrollments"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_student_id_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_cohort_id_cohorts_id_fk" FOREIGN KEY ("cohort_id") REFERENCES "public"."cohorts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "journal_entries" ADD CONSTRAINT "journal_entries_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "journal_lines" ADD CONSTRAINT "journal_lines_journal_entry_id_journal_entries_id_fk" FOREIGN KEY ("journal_entry_id") REFERENCES "public"."journal_entries"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "journal_lines" ADD CONSTRAINT "journal_lines_cost_center_id_cost_centers_id_fk" FOREIGN KEY ("cost_center_id") REFERENCES "public"."cost_centers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "partner_settlements" ADD CONSTRAINT "partner_settlements_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "partner_settlements" ADD CONSTRAINT "partner_settlements_partner_id_partners_id_fk" FOREIGN KEY ("partner_id") REFERENCES "public"."partners"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "partner_settlements" ADD CONSTRAINT "partner_settlements_cohort_id_cohorts_id_fk" FOREIGN KEY ("cohort_id") REFERENCES "public"."cohorts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_invoice_id_invoices_id_fk" FOREIGN KEY ("invoice_id") REFERENCES "public"."invoices"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_verified_by_users_id_fk" FOREIGN KEY ("verified_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "refunds" ADD CONSTRAINT "refunds_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "refunds" ADD CONSTRAINT "refunds_invoice_id_invoices_id_fk" FOREIGN KEY ("invoice_id") REFERENCES "public"."invoices"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "refunds" ADD CONSTRAINT "refunds_enrollment_id_enrollments_id_fk" FOREIGN KEY ("enrollment_id") REFERENCES "public"."enrollments"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "refunds" ADD CONSTRAINT "refunds_requested_by_users_id_fk" FOREIGN KEY ("requested_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "refunds" ADD CONSTRAINT "refunds_approved_by_users_id_fk" FOREIGN KEY ("approved_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "alumni_profiles" ADD CONSTRAINT "alumni_profiles_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "alumni_profiles" ADD CONSTRAINT "alumni_profiles_student_id_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "certificates" ADD CONSTRAINT "certificates_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "certificates" ADD CONSTRAINT "certificates_student_id_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "certificates" ADD CONSTRAINT "certificates_graduation_record_id_graduation_records_id_fk" FOREIGN KEY ("graduation_record_id") REFERENCES "public"."graduation_records"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "certificates" ADD CONSTRAINT "certificates_program_id_programs_id_fk" FOREIGN KEY ("program_id") REFERENCES "public"."programs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "certificates" ADD CONSTRAINT "certificates_issued_by_users_id_fk" FOREIGN KEY ("issued_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "graduation_records" ADD CONSTRAINT "graduation_records_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "graduation_records" ADD CONSTRAINT "graduation_records_student_id_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "graduation_records" ADD CONSTRAINT "graduation_records_enrollment_id_enrollments_id_fk" FOREIGN KEY ("enrollment_id") REFERENCES "public"."enrollments"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "graduation_records" ADD CONSTRAINT "graduation_records_cohort_id_cohorts_id_fk" FOREIGN KEY ("cohort_id") REFERENCES "public"."cohorts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "graduation_records" ADD CONSTRAINT "graduation_records_program_id_programs_id_fk" FOREIGN KEY ("program_id") REFERENCES "public"."programs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "graduation_records" ADD CONSTRAINT "graduation_records_approved_by_users_id_fk" FOREIGN KEY ("approved_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "job_vacancies" ADD CONSTRAINT "job_vacancies_employer_id_employers_id_fk" FOREIGN KEY ("employer_id") REFERENCES "public"."employers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_recipient_user_id_users_id_fk" FOREIGN KEY ("recipient_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quality_findings" ADD CONSTRAINT "quality_findings_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quality_findings" ADD CONSTRAINT "quality_findings_reported_by_users_id_fk" FOREIGN KEY ("reported_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_approval_workflows_tenant" ON "approval_workflows" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "idx_audit_tenant" ON "audit_events" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "idx_audit_entity" ON "audit_events" USING btree ("entity_type","entity_id");--> statement-breakpoint
CREATE INDEX "idx_cost_centers_tenant" ON "cost_centers" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "idx_partner_contracts_tenant" ON "partner_contracts" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "idx_partners_tenant" ON "partners" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "idx_regional_offices_tenant" ON "regional_offices" USING btree ("tenant_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_role_permission" ON "role_permissions" USING btree ("role_id","permission_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_user_tenant_role" ON "tenant_memberships" USING btree ("user_id","tenant_id","role_id");--> statement-breakpoint
CREATE INDEX "idx_memberships_user" ON "tenant_memberships" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_memberships_tenant" ON "tenant_memberships" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "idx_sessions_user" ON "user_sessions" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_admissions_tenant" ON "admission_applications" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "idx_campaigns_tenant" ON "campaigns" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "idx_commission_rules_tenant" ON "commission_rules" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "idx_leads_tenant" ON "leads" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "idx_leads_email" ON "leads" USING btree ("email");--> statement-breakpoint
CREATE INDEX "idx_attendance_session" ON "class_attendance" USING btree ("session_id");--> statement-breakpoint
CREATE INDEX "idx_sessions_cohort" ON "class_sessions" USING btree ("cohort_id");--> statement-breakpoint
CREATE INDEX "idx_cohorts_tenant" ON "cohorts" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "idx_enrollments_tenant" ON "enrollments" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "idx_enrollments_cohort" ON "enrollments" USING btree ("cohort_id");--> statement-breakpoint
CREATE INDEX "idx_students_tenant" ON "students" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "idx_trainer_assignments_tenant" ON "trainer_assignments" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "idx_trainer_assignments_trainer" ON "trainer_assignments" USING btree ("trainer_id");--> statement-breakpoint
CREATE INDEX "idx_trainer_assignments_cohort" ON "trainer_assignments" USING btree ("cohort_id");--> statement-breakpoint
CREATE INDEX "idx_trainer_certs_trainer" ON "trainer_certifications" USING btree ("trainer_id");--> statement-breakpoint
CREATE INDEX "idx_credit_ledger_trainer" ON "trainer_credit_ledger" USING btree ("trainer_id");--> statement-breakpoint
CREATE INDEX "idx_credit_ledger_tenant" ON "trainer_credit_ledger" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "idx_trainer_evals_trainer" ON "trainer_evaluations" USING btree ("trainer_id");--> statement-breakpoint
CREATE INDEX "idx_fee_calc_tenant" ON "trainer_fee_calculations" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "idx_fee_calc_trainer" ON "trainer_fee_calculations" USING btree ("trainer_id");--> statement-breakpoint
CREATE INDEX "idx_trainer_payments_tenant" ON "trainer_payments" USING btree ("tenant_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_trainer_payment_ref" ON "trainer_payments" USING btree ("payment_reference");--> statement-breakpoint
CREATE INDEX "idx_rate_cards_tenant" ON "trainer_rate_cards" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "idx_timesheets_assignment" ON "trainer_timesheets" USING btree ("assignment_id");--> statement-breakpoint
CREATE INDEX "idx_trainers_tenant" ON "trainers" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "idx_assessment_results_student" ON "assessment_results" USING btree ("student_id");--> statement-breakpoint
CREATE INDEX "idx_assessments_cohort" ON "assessments" USING btree ("cohort_id");--> statement-breakpoint
CREATE INDEX "idx_passport_student" ON "competency_passports" USING btree ("student_id");--> statement-breakpoint
CREATE INDEX "idx_lab_sessions_tenant" ON "lab_sessions" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "idx_lab_sessions_student" ON "lab_sessions" USING btree ("student_id");--> statement-breakpoint
CREATE INDEX "idx_learning_modules_program" ON "learning_modules" USING btree ("program_id");--> statement-breakpoint
CREATE INDEX "idx_learning_progress_student" ON "learning_progress" USING btree ("student_id");--> statement-breakpoint
CREATE INDEX "idx_periods_tenant" ON "accounting_periods" USING btree ("tenant_id","period_code");--> statement-breakpoint
CREATE INDEX "idx_class_costs_cohort" ON "class_costs" USING btree ("cohort_id");--> statement-breakpoint
CREATE INDEX "idx_outbox_status" ON "integration_outbox" USING btree ("target_system","status");--> statement-breakpoint
CREATE INDEX "idx_invoices_tenant" ON "invoices" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "idx_invoices_enrollment" ON "invoices" USING btree ("enrollment_id");--> statement-breakpoint
CREATE INDEX "idx_journals_tenant" ON "journal_entries" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "idx_journal_lines_entry" ON "journal_lines" USING btree ("journal_entry_id");--> statement-breakpoint
CREATE INDEX "idx_settlements_partner" ON "partner_settlements" USING btree ("partner_id");--> statement-breakpoint
CREATE INDEX "idx_payments_invoice" ON "payments" USING btree ("invoice_id");--> statement-breakpoint
CREATE INDEX "idx_refunds_tenant" ON "refunds" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "idx_alumni_tenant" ON "alumni_profiles" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "idx_certs_verification" ON "certificates" USING btree ("verification_code");--> statement-breakpoint
CREATE INDEX "idx_certs_student" ON "certificates" USING btree ("student_id");--> statement-breakpoint
CREATE INDEX "idx_graduation_student" ON "graduation_records" USING btree ("student_id");--> statement-breakpoint
CREATE INDEX "idx_notifications_user" ON "notifications" USING btree ("recipient_user_id");--> statement-breakpoint
CREATE INDEX "idx_qa_findings_tenant" ON "quality_findings" USING btree ("tenant_id");