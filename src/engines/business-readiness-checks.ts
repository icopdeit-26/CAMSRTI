import {sql} from 'drizzle-orm';
import type {AppDatabase} from '@/db/client';
import type {BusinessPrerequisites} from './business-readiness-policy';

/** Call inside the authorized tenant transaction. Never returns credentials. */
export async function readBusinessPrerequisites(db:AppDatabase,tenantId:string):Promise<BusinessPrerequisites>{
   const result=await db.execute(sql`
    SELECT EXISTS(SELECT 1 FROM public.tenant_memberships m JOIN public.users u ON u.id=m.user_id JOIN public.roles r ON r.id=m.role_id
      WHERE m.tenant_id=${tenantId} AND m.is_active AND u.is_active AND u.mfa_enabled AND u.mfa_secret ~ '^[A-Z2-7]{32,128} AND r.is_privileged AND NOT r.can_approve_finance) AS admin,
    EXISTS(SELECT 1 FROM public.programs p JOIN public.curriculum_versions cv ON cv.program_id=p.id AND cv.version=p.current_version
      WHERE p.status='published' AND p.approved_by IS NOT NULL AND p.approved_at IS NOT NULL AND cv.status='approved' AND cv.approved_by IS NOT NULL AND cv.approved_at IS NOT NULL) AS program,
    EXISTS(SELECT 1 FROM public.cohorts c JOIN public.programs p ON p.id=c.program_id JOIN public.curriculum_versions cv ON cv.program_id=p.id AND cv.version=c.curriculum_version
      WHERE c.tenant_id=${tenantId} AND c.status='open' AND c.approved_by IS NOT NULL AND c.approved_budget_amount>0 AND c.start_date<c.end_date AND c.end_date>now() AND p.status='published' AND p.approved_by IS NOT NULL AND p.approved_at IS NOT NULL AND cv.status='approved' AND cv.approved_by IS NOT NULL AND cv.approved_at IS NOT NULL) AS cohort,
    EXISTS(SELECT 1 FROM public.tenant_memberships m JOIN public.users u ON u.id=m.user_id JOIN public.roles r ON r.id=m.role_id
      JOIN public.role_permissions rp ON rp.role_id=r.id JOIN public.permissions p ON p.id=rp.permission_id
      JOIN public.tenant_memberships n ON n.tenant_id=m.tenant_id AND n.user_id<>m.user_id JOIN public.users v ON v.id=n.user_id JOIN public.roles s ON s.id=n.role_id
      JOIN public.role_permissions sp ON sp.role_id=s.id JOIN public.permissions q ON q.id=sp.permission_id
      WHERE m.tenant_id=${tenantId} AND m.is_active AND n.is_active AND u.is_active AND v.is_active AND u.mfa_enabled AND v.mfa_enabled
      AND u.mfa_secret ~ '^[A-Z2-7]{32,128}
      AND r.code='national_academic_manager' AND s.code='academy_director' AND r.is_privileged AND s.is_privileged
      AND p.code='academic:configure' AND q.code='academic:configure') AS academic_users,
    EXISTS(SELECT 1 FROM public.tenant_memberships m JOIN public.users u ON u.id=m.user_id JOIN public.roles r ON r.id=m.role_id
      JOIN public.role_permissions rp ON rp.role_id=r.id JOIN public.permissions p ON p.id=rp.permission_id
      JOIN public.tenant_memberships n ON n.tenant_id=m.tenant_id AND n.user_id<>m.user_id JOIN public.users v ON v.id=n.user_id JOIN public.roles s ON s.id=n.role_id
      JOIN public.role_permissions sp ON sp.role_id=s.id JOIN public.permissions q ON q.id=sp.permission_id
      WHERE m.tenant_id=${tenantId} AND m.is_active AND n.is_active AND u.is_active AND v.is_active AND u.mfa_enabled AND v.mfa_enabled
      AND u.mfa_secret ~ '^[A-Z2-7]{32,128} AND NOT r.can_approve_finance AND p.code='finance:post' AND s.code='national_finance_manager' AND s.is_privileged AND s.can_approve_finance AND s.approval_authority_limit>0 AND q.code='finance:approve') AS finance_users,
    (SELECT count(*)=6 FROM public.chart_of_accounts a JOIN (VALUES ('1101-CASH-BANK','asset','debit'),('1201-AR-TUITION','asset','debit'),('2101-TRAINER-PAYABLE','liability','credit'),('2301-DEFERRED-REVENUE','liability','credit'),('4101-TUITION-REVENUE','revenue','credit'),('5101-TRAINER-EXPENSE','expense','debit')) AS req(code,typ,balance) ON a.account_code=req.code AND a.account_type=req.typ AND a.normal_balance=req.balance WHERE a.is_active) AS coa,
    (SELECT count(*)=1 AND count(*) FILTER(WHERE NOT is_locked AND start_date<=now() AND end_date>=now())=1 FROM public.accounting_periods WHERE tenant_id=${tenantId} AND period_code=to_char(now() AT TIME ZONE 'UTC','YYYY-MM')) AS period
   `);
   const rows=(Array.isArray(result)?result:(result as {rows?:unknown[]}).rows??[]) as BusinessPrerequisites[];
   return rows[0]??{admin:false,program:false,cohort:false,academic_users:false,finance_users:false,coa:false,period:false}; AND r.code='super_admin' AND r.is_privileged AND NOT r.can_approve_finance) AS admin,
    EXISTS(SELECT 1 FROM public.programs p JOIN public.curriculum_versions cv ON cv.program_id=p.id AND cv.version=p.current_version
      WHERE p.status='published' AND p.approved_by IS NOT NULL AND p.approved_at IS NOT NULL AND cv.status='approved' AND cv.approved_by IS NOT NULL AND cv.approved_at IS NOT NULL) AS program,
    EXISTS(SELECT 1 FROM public.cohorts c JOIN public.programs p ON p.id=c.program_id JOIN public.curriculum_versions cv ON cv.program_id=p.id AND cv.version=c.curriculum_version
      WHERE c.tenant_id=${tenantId} AND c.status='open' AND c.approved_by IS NOT NULL AND c.approved_budget_amount>0 AND c.start_date<c.end_date AND c.end_date>now() AND p.status='published' AND p.approved_by IS NOT NULL AND p.approved_at IS NOT NULL AND cv.status='approved' AND cv.approved_by IS NOT NULL AND cv.approved_at IS NOT NULL) AS cohort,
    EXISTS(SELECT 1 FROM public.tenant_memberships m JOIN public.users u ON u.id=m.user_id JOIN public.roles r ON r.id=m.role_id
      JOIN public.role_permissions rp ON rp.role_id=r.id JOIN public.permissions p ON p.id=rp.permission_id
      JOIN public.tenant_memberships n ON n.tenant_id=m.tenant_id AND n.user_id<>m.user_id JOIN public.users v ON v.id=n.user_id JOIN public.roles s ON s.id=n.role_id
      JOIN public.role_permissions sp ON sp.role_id=s.id JOIN public.permissions q ON q.id=sp.permission_id
      WHERE m.tenant_id=${tenantId} AND m.is_active AND n.is_active AND u.is_active AND v.is_active AND u.mfa_enabled AND v.mfa_enabled
      AND u.mfa_secret IS NOT NULL AND v.mfa_secret IS NOT NULL
      AND r.code='national_academic_manager' AND s.code='academy_director' AND r.is_privileged AND s.is_privileged
      AND p.code='academic:configure' AND q.code='academic:configure') AS academic_users,
    EXISTS(SELECT 1 FROM public.tenant_memberships m JOIN public.users u ON u.id=m.user_id JOIN public.roles r ON r.id=m.role_id
      JOIN public.role_permissions rp ON rp.role_id=r.id JOIN public.permissions p ON p.id=rp.permission_id
      JOIN public.tenant_memberships n ON n.tenant_id=m.tenant_id AND n.user_id<>m.user_id JOIN public.users v ON v.id=n.user_id JOIN public.roles s ON s.id=n.role_id
      JOIN public.role_permissions sp ON sp.role_id=s.id JOIN public.permissions q ON q.id=sp.permission_id
      WHERE m.tenant_id=${tenantId} AND m.is_active AND n.is_active AND u.is_active AND v.is_active AND u.mfa_enabled AND v.mfa_enabled
      AND r.code='national_finance_staff' AND NOT r.can_approve_finance AND p.code='finance:post' AND s.code='national_finance_manager' AND s.can_approve_finance AND s.approval_authority_limit>0 AND q.code='finance:approve') AS finance_users,
    (SELECT count(*)=6 FROM public.chart_of_accounts a JOIN (VALUES ('1101-CASH-BANK','asset','debit'),('1201-AR-TUITION','asset','debit'),('2101-TRAINER-PAYABLE','liability','credit'),('2301-DEFERRED-REVENUE','liability','credit'),('4101-TUITION-REVENUE','revenue','credit'),('5101-TRAINER-EXPENSE','expense','debit')) AS req(code,typ,balance) ON a.account_code=req.code AND a.account_type=req.typ AND a.normal_balance=req.balance WHERE a.is_active) AS coa,
    (SELECT count(*)=1 AND count(*) FILTER(WHERE NOT is_locked AND start_date<=now() AND end_date>=now())=1 FROM public.accounting_periods WHERE tenant_id=${tenantId} AND period_code=to_char(now() AT TIME ZONE 'UTC','YYYY-MM')) AS period
   `);
   const rows=(Array.isArray(result)?result:(result as {rows?:unknown[]}).rows??[]) as BusinessPrerequisites[];
   return rows[0]??{admin:false,program:false,cohort:false,academic_users:false,finance_users:false,coa:false,period:false}; AND v.mfa_secret ~ '^[A-Z2-7]{32,128}
      AND r.code='national_academic_manager' AND s.code='academy_director' AND r.is_privileged AND s.is_privileged
      AND p.code='academic:configure' AND q.code='academic:configure') AS academic_users,
    EXISTS(SELECT 1 FROM public.tenant_memberships m JOIN public.users u ON u.id=m.user_id JOIN public.roles r ON r.id=m.role_id
      JOIN public.role_permissions rp ON rp.role_id=r.id JOIN public.permissions p ON p.id=rp.permission_id
      JOIN public.tenant_memberships n ON n.tenant_id=m.tenant_id AND n.user_id<>m.user_id JOIN public.users v ON v.id=n.user_id JOIN public.roles s ON s.id=n.role_id
      JOIN public.role_permissions sp ON sp.role_id=s.id JOIN public.permissions q ON q.id=sp.permission_id
      WHERE m.tenant_id=${tenantId} AND m.is_active AND n.is_active AND u.is_active AND v.is_active AND u.mfa_enabled AND v.mfa_enabled
      AND r.code='national_finance_staff' AND NOT r.can_approve_finance AND p.code='finance:post' AND s.code='national_finance_manager' AND s.can_approve_finance AND s.approval_authority_limit>0 AND q.code='finance:approve') AS finance_users,
    (SELECT count(*)=6 FROM public.chart_of_accounts a JOIN (VALUES ('1101-CASH-BANK','asset','debit'),('1201-AR-TUITION','asset','debit'),('2101-TRAINER-PAYABLE','liability','credit'),('2301-DEFERRED-REVENUE','liability','credit'),('4101-TUITION-REVENUE','revenue','credit'),('5101-TRAINER-EXPENSE','expense','debit')) AS req(code,typ,balance) ON a.account_code=req.code AND a.account_type=req.typ AND a.normal_balance=req.balance WHERE a.is_active) AS coa,
    (SELECT count(*)=1 AND count(*) FILTER(WHERE NOT is_locked AND start_date<=now() AND end_date>=now())=1 FROM public.accounting_periods WHERE tenant_id=${tenantId} AND period_code=to_char(now() AT TIME ZONE 'UTC','YYYY-MM')) AS period
   `);
   const rows=(Array.isArray(result)?result:(result as {rows?:unknown[]}).rows??[]) as BusinessPrerequisites[];
   return rows[0]??{admin:false,program:false,cohort:false,academic_users:false,finance_users:false,coa:false,period:false}; AND r.code='super_admin' AND r.is_privileged AND NOT r.can_approve_finance) AS admin,
    EXISTS(SELECT 1 FROM public.programs p JOIN public.curriculum_versions cv ON cv.program_id=p.id AND cv.version=p.current_version
      WHERE p.status='published' AND p.approved_by IS NOT NULL AND p.approved_at IS NOT NULL AND cv.status='approved' AND cv.approved_by IS NOT NULL AND cv.approved_at IS NOT NULL) AS program,
    EXISTS(SELECT 1 FROM public.cohorts c JOIN public.programs p ON p.id=c.program_id JOIN public.curriculum_versions cv ON cv.program_id=p.id AND cv.version=c.curriculum_version
      WHERE c.tenant_id=${tenantId} AND c.status='open' AND c.approved_by IS NOT NULL AND c.approved_budget_amount>0 AND c.start_date<c.end_date AND c.end_date>now() AND p.status='published' AND p.approved_by IS NOT NULL AND p.approved_at IS NOT NULL AND cv.status='approved' AND cv.approved_by IS NOT NULL AND cv.approved_at IS NOT NULL) AS cohort,
    EXISTS(SELECT 1 FROM public.tenant_memberships m JOIN public.users u ON u.id=m.user_id JOIN public.roles r ON r.id=m.role_id
      JOIN public.role_permissions rp ON rp.role_id=r.id JOIN public.permissions p ON p.id=rp.permission_id
      JOIN public.tenant_memberships n ON n.tenant_id=m.tenant_id AND n.user_id<>m.user_id JOIN public.users v ON v.id=n.user_id JOIN public.roles s ON s.id=n.role_id
      JOIN public.role_permissions sp ON sp.role_id=s.id JOIN public.permissions q ON q.id=sp.permission_id
      WHERE m.tenant_id=${tenantId} AND m.is_active AND n.is_active AND u.is_active AND v.is_active AND u.mfa_enabled AND v.mfa_enabled
      AND u.mfa_secret IS NOT NULL AND v.mfa_secret IS NOT NULL
      AND r.code='national_academic_manager' AND s.code='academy_director' AND r.is_privileged AND s.is_privileged
      AND p.code='academic:configure' AND q.code='academic:configure') AS academic_users,
    EXISTS(SELECT 1 FROM public.tenant_memberships m JOIN public.users u ON u.id=m.user_id JOIN public.roles r ON r.id=m.role_id
      JOIN public.role_permissions rp ON rp.role_id=r.id JOIN public.permissions p ON p.id=rp.permission_id
      JOIN public.tenant_memberships n ON n.tenant_id=m.tenant_id AND n.user_id<>m.user_id JOIN public.users v ON v.id=n.user_id JOIN public.roles s ON s.id=n.role_id
      JOIN public.role_permissions sp ON sp.role_id=s.id JOIN public.permissions q ON q.id=sp.permission_id
      WHERE m.tenant_id=${tenantId} AND m.is_active AND n.is_active AND u.is_active AND v.is_active AND u.mfa_enabled AND v.mfa_enabled
      AND r.code='national_finance_staff' AND NOT r.can_approve_finance AND p.code='finance:post' AND s.code='national_finance_manager' AND s.can_approve_finance AND s.approval_authority_limit>0 AND q.code='finance:approve') AS finance_users,
    (SELECT count(*)=6 FROM public.chart_of_accounts a JOIN (VALUES ('1101-CASH-BANK','asset','debit'),('1201-AR-TUITION','asset','debit'),('2101-TRAINER-PAYABLE','liability','credit'),('2301-DEFERRED-REVENUE','liability','credit'),('4101-TUITION-REVENUE','revenue','credit'),('5101-TRAINER-EXPENSE','expense','debit')) AS req(code,typ,balance) ON a.account_code=req.code AND a.account_type=req.typ AND a.normal_balance=req.balance WHERE a.is_active) AS coa,
    (SELECT count(*)=1 AND count(*) FILTER(WHERE NOT is_locked AND start_date<=now() AND end_date>=now())=1 FROM public.accounting_periods WHERE tenant_id=${tenantId} AND period_code=to_char(now() AT TIME ZONE 'UTC','YYYY-MM')) AS period
   `);
   const rows=(Array.isArray(result)?result:(result as {rows?:unknown[]}).rows??[]) as BusinessPrerequisites[];
   return rows[0]??{admin:false,program:false,cohort:false,academic_users:false,finance_users:false,coa:false,period:false}; AND u.mfa_secret<>v.mfa_secret
      AND r.code='national_academic_manager' AND s.code='academy_director' AND r.is_privileged AND s.is_privileged
      AND p.code='academic:configure' AND q.code='academic:configure') AS academic_users,
    EXISTS(SELECT 1 FROM public.tenant_memberships m JOIN public.users u ON u.id=m.user_id JOIN public.roles r ON r.id=m.role_id
      JOIN public.role_permissions rp ON rp.role_id=r.id JOIN public.permissions p ON p.id=rp.permission_id
      JOIN public.tenant_memberships n ON n.tenant_id=m.tenant_id AND n.user_id<>m.user_id JOIN public.users v ON v.id=n.user_id JOIN public.roles s ON s.id=n.role_id
      JOIN public.role_permissions sp ON sp.role_id=s.id JOIN public.permissions q ON q.id=sp.permission_id
      WHERE m.tenant_id=${tenantId} AND m.is_active AND n.is_active AND u.is_active AND v.is_active AND u.mfa_enabled AND v.mfa_enabled
      AND r.code='national_finance_staff' AND NOT r.can_approve_finance AND p.code='finance:post' AND s.code='national_finance_manager' AND s.can_approve_finance AND s.approval_authority_limit>0 AND q.code='finance:approve') AS finance_users,
    (SELECT count(*)=6 FROM public.chart_of_accounts a JOIN (VALUES ('1101-CASH-BANK','asset','debit'),('1201-AR-TUITION','asset','debit'),('2101-TRAINER-PAYABLE','liability','credit'),('2301-DEFERRED-REVENUE','liability','credit'),('4101-TUITION-REVENUE','revenue','credit'),('5101-TRAINER-EXPENSE','expense','debit')) AS req(code,typ,balance) ON a.account_code=req.code AND a.account_type=req.typ AND a.normal_balance=req.balance WHERE a.is_active) AS coa,
    (SELECT count(*)=1 AND count(*) FILTER(WHERE NOT is_locked AND start_date<=now() AND end_date>=now())=1 FROM public.accounting_periods WHERE tenant_id=${tenantId} AND period_code=to_char(now() AT TIME ZONE 'UTC','YYYY-MM')) AS period
   `);
   const rows=(Array.isArray(result)?result:(result as {rows?:unknown[]}).rows??[]) as BusinessPrerequisites[];
   return rows[0]??{admin:false,program:false,cohort:false,academic_users:false,finance_users:false,coa:false,period:false}; AND r.code='super_admin' AND r.is_privileged AND NOT r.can_approve_finance) AS admin,
    EXISTS(SELECT 1 FROM public.programs p JOIN public.curriculum_versions cv ON cv.program_id=p.id AND cv.version=p.current_version
      WHERE p.status='published' AND p.approved_by IS NOT NULL AND p.approved_at IS NOT NULL AND cv.status='approved' AND cv.approved_by IS NOT NULL AND cv.approved_at IS NOT NULL) AS program,
    EXISTS(SELECT 1 FROM public.cohorts c JOIN public.programs p ON p.id=c.program_id JOIN public.curriculum_versions cv ON cv.program_id=p.id AND cv.version=c.curriculum_version
      WHERE c.tenant_id=${tenantId} AND c.status='open' AND c.approved_by IS NOT NULL AND c.approved_budget_amount>0 AND c.start_date<c.end_date AND c.end_date>now() AND p.status='published' AND p.approved_by IS NOT NULL AND p.approved_at IS NOT NULL AND cv.status='approved' AND cv.approved_by IS NOT NULL AND cv.approved_at IS NOT NULL) AS cohort,
    EXISTS(SELECT 1 FROM public.tenant_memberships m JOIN public.users u ON u.id=m.user_id JOIN public.roles r ON r.id=m.role_id
      JOIN public.role_permissions rp ON rp.role_id=r.id JOIN public.permissions p ON p.id=rp.permission_id
      JOIN public.tenant_memberships n ON n.tenant_id=m.tenant_id AND n.user_id<>m.user_id JOIN public.users v ON v.id=n.user_id JOIN public.roles s ON s.id=n.role_id
      JOIN public.role_permissions sp ON sp.role_id=s.id JOIN public.permissions q ON q.id=sp.permission_id
      WHERE m.tenant_id=${tenantId} AND m.is_active AND n.is_active AND u.is_active AND v.is_active AND u.mfa_enabled AND v.mfa_enabled
      AND u.mfa_secret IS NOT NULL AND v.mfa_secret IS NOT NULL
      AND r.code='national_academic_manager' AND s.code='academy_director' AND r.is_privileged AND s.is_privileged
      AND p.code='academic:configure' AND q.code='academic:configure') AS academic_users,
    EXISTS(SELECT 1 FROM public.tenant_memberships m JOIN public.users u ON u.id=m.user_id JOIN public.roles r ON r.id=m.role_id
      JOIN public.role_permissions rp ON rp.role_id=r.id JOIN public.permissions p ON p.id=rp.permission_id
      JOIN public.tenant_memberships n ON n.tenant_id=m.tenant_id AND n.user_id<>m.user_id JOIN public.users v ON v.id=n.user_id JOIN public.roles s ON s.id=n.role_id
      JOIN public.role_permissions sp ON sp.role_id=s.id JOIN public.permissions q ON q.id=sp.permission_id
      WHERE m.tenant_id=${tenantId} AND m.is_active AND n.is_active AND u.is_active AND v.is_active AND u.mfa_enabled AND v.mfa_enabled
      AND r.code='national_finance_staff' AND NOT r.can_approve_finance AND p.code='finance:post' AND s.code='national_finance_manager' AND s.can_approve_finance AND s.approval_authority_limit>0 AND q.code='finance:approve') AS finance_users,
    (SELECT count(*)=6 FROM public.chart_of_accounts a JOIN (VALUES ('1101-CASH-BANK','asset','debit'),('1201-AR-TUITION','asset','debit'),('2101-TRAINER-PAYABLE','liability','credit'),('2301-DEFERRED-REVENUE','liability','credit'),('4101-TUITION-REVENUE','revenue','credit'),('5101-TRAINER-EXPENSE','expense','debit')) AS req(code,typ,balance) ON a.account_code=req.code AND a.account_type=req.typ AND a.normal_balance=req.balance WHERE a.is_active) AS coa,
    (SELECT count(*)=1 AND count(*) FILTER(WHERE NOT is_locked AND start_date<=now() AND end_date>=now())=1 FROM public.accounting_periods WHERE tenant_id=${tenantId} AND period_code=to_char(now() AT TIME ZONE 'UTC','YYYY-MM')) AS period
   `);
   const rows=(Array.isArray(result)?result:(result as {rows?:unknown[]}).rows??[]) as BusinessPrerequisites[];
   return rows[0]??{admin:false,program:false,cohort:false,academic_users:false,finance_users:false,coa:false,period:false}; AND v.mfa_secret ~ '^[A-Z2-7]{32,128} AND NOT r.can_approve_finance AND p.code='finance:post' AND s.code='national_finance_manager' AND s.can_approve_finance AND s.approval_authority_limit>0 AND q.code='finance:approve') AS finance_users,
    (SELECT count(*)=6 FROM public.chart_of_accounts a JOIN (VALUES ('1101-CASH-BANK','asset','debit'),('1201-AR-TUITION','asset','debit'),('2101-TRAINER-PAYABLE','liability','credit'),('2301-DEFERRED-REVENUE','liability','credit'),('4101-TUITION-REVENUE','revenue','credit'),('5101-TRAINER-EXPENSE','expense','debit')) AS req(code,typ,balance) ON a.account_code=req.code AND a.account_type=req.typ AND a.normal_balance=req.balance WHERE a.is_active) AS coa,
    (SELECT count(*)=1 AND count(*) FILTER(WHERE NOT is_locked AND start_date<=now() AND end_date>=now())=1 FROM public.accounting_periods WHERE tenant_id=${tenantId} AND period_code=to_char(now() AT TIME ZONE 'UTC','YYYY-MM')) AS period
   `);
   const rows=(Array.isArray(result)?result:(result as {rows?:unknown[]}).rows??[]) as BusinessPrerequisites[];
   return rows[0]??{admin:false,program:false,cohort:false,academic_users:false,finance_users:false,coa:false,period:false}; AND r.code='super_admin' AND r.is_privileged AND NOT r.can_approve_finance) AS admin,
    EXISTS(SELECT 1 FROM public.programs p JOIN public.curriculum_versions cv ON cv.program_id=p.id AND cv.version=p.current_version
      WHERE p.status='published' AND p.approved_by IS NOT NULL AND p.approved_at IS NOT NULL AND cv.status='approved' AND cv.approved_by IS NOT NULL AND cv.approved_at IS NOT NULL) AS program,
    EXISTS(SELECT 1 FROM public.cohorts c JOIN public.programs p ON p.id=c.program_id JOIN public.curriculum_versions cv ON cv.program_id=p.id AND cv.version=c.curriculum_version
      WHERE c.tenant_id=${tenantId} AND c.status='open' AND c.approved_by IS NOT NULL AND c.approved_budget_amount>0 AND c.start_date<c.end_date AND c.end_date>now() AND p.status='published' AND p.approved_by IS NOT NULL AND p.approved_at IS NOT NULL AND cv.status='approved' AND cv.approved_by IS NOT NULL AND cv.approved_at IS NOT NULL) AS cohort,
    EXISTS(SELECT 1 FROM public.tenant_memberships m JOIN public.users u ON u.id=m.user_id JOIN public.roles r ON r.id=m.role_id
      JOIN public.role_permissions rp ON rp.role_id=r.id JOIN public.permissions p ON p.id=rp.permission_id
      JOIN public.tenant_memberships n ON n.tenant_id=m.tenant_id AND n.user_id<>m.user_id JOIN public.users v ON v.id=n.user_id JOIN public.roles s ON s.id=n.role_id
      JOIN public.role_permissions sp ON sp.role_id=s.id JOIN public.permissions q ON q.id=sp.permission_id
      WHERE m.tenant_id=${tenantId} AND m.is_active AND n.is_active AND u.is_active AND v.is_active AND u.mfa_enabled AND v.mfa_enabled
      AND u.mfa_secret IS NOT NULL AND v.mfa_secret IS NOT NULL
      AND r.code='national_academic_manager' AND s.code='academy_director' AND r.is_privileged AND s.is_privileged
      AND p.code='academic:configure' AND q.code='academic:configure') AS academic_users,
    EXISTS(SELECT 1 FROM public.tenant_memberships m JOIN public.users u ON u.id=m.user_id JOIN public.roles r ON r.id=m.role_id
      JOIN public.role_permissions rp ON rp.role_id=r.id JOIN public.permissions p ON p.id=rp.permission_id
      JOIN public.tenant_memberships n ON n.tenant_id=m.tenant_id AND n.user_id<>m.user_id JOIN public.users v ON v.id=n.user_id JOIN public.roles s ON s.id=n.role_id
      JOIN public.role_permissions sp ON sp.role_id=s.id JOIN public.permissions q ON q.id=sp.permission_id
      WHERE m.tenant_id=${tenantId} AND m.is_active AND n.is_active AND u.is_active AND v.is_active AND u.mfa_enabled AND v.mfa_enabled
      AND r.code='national_finance_staff' AND NOT r.can_approve_finance AND p.code='finance:post' AND s.code='national_finance_manager' AND s.can_approve_finance AND s.approval_authority_limit>0 AND q.code='finance:approve') AS finance_users,
    (SELECT count(*)=6 FROM public.chart_of_accounts a JOIN (VALUES ('1101-CASH-BANK','asset','debit'),('1201-AR-TUITION','asset','debit'),('2101-TRAINER-PAYABLE','liability','credit'),('2301-DEFERRED-REVENUE','liability','credit'),('4101-TUITION-REVENUE','revenue','credit'),('5101-TRAINER-EXPENSE','expense','debit')) AS req(code,typ,balance) ON a.account_code=req.code AND a.account_type=req.typ AND a.normal_balance=req.balance WHERE a.is_active) AS coa,
    (SELECT count(*)=1 AND count(*) FILTER(WHERE NOT is_locked AND start_date<=now() AND end_date>=now())=1 FROM public.accounting_periods WHERE tenant_id=${tenantId} AND period_code=to_char(now() AT TIME ZONE 'UTC','YYYY-MM')) AS period
   `);
   const rows=(Array.isArray(result)?result:(result as {rows?:unknown[]}).rows??[]) as BusinessPrerequisites[];
   return rows[0]??{admin:false,program:false,cohort:false,academic_users:false,finance_users:false,coa:false,period:false}; AND v.mfa_secret ~ '^[A-Z2-7]{32,128}
      AND r.code='national_academic_manager' AND s.code='academy_director' AND r.is_privileged AND s.is_privileged
      AND p.code='academic:configure' AND q.code='academic:configure') AS academic_users,
    EXISTS(SELECT 1 FROM public.tenant_memberships m JOIN public.users u ON u.id=m.user_id JOIN public.roles r ON r.id=m.role_id
      JOIN public.role_permissions rp ON rp.role_id=r.id JOIN public.permissions p ON p.id=rp.permission_id
      JOIN public.tenant_memberships n ON n.tenant_id=m.tenant_id AND n.user_id<>m.user_id JOIN public.users v ON v.id=n.user_id JOIN public.roles s ON s.id=n.role_id
      JOIN public.role_permissions sp ON sp.role_id=s.id JOIN public.permissions q ON q.id=sp.permission_id
      WHERE m.tenant_id=${tenantId} AND m.is_active AND n.is_active AND u.is_active AND v.is_active AND u.mfa_enabled AND v.mfa_enabled
      AND r.code='national_finance_staff' AND NOT r.can_approve_finance AND p.code='finance:post' AND s.code='national_finance_manager' AND s.can_approve_finance AND s.approval_authority_limit>0 AND q.code='finance:approve') AS finance_users,
    (SELECT count(*)=6 FROM public.chart_of_accounts a JOIN (VALUES ('1101-CASH-BANK','asset','debit'),('1201-AR-TUITION','asset','debit'),('2101-TRAINER-PAYABLE','liability','credit'),('2301-DEFERRED-REVENUE','liability','credit'),('4101-TUITION-REVENUE','revenue','credit'),('5101-TRAINER-EXPENSE','expense','debit')) AS req(code,typ,balance) ON a.account_code=req.code AND a.account_type=req.typ AND a.normal_balance=req.balance WHERE a.is_active) AS coa,
    (SELECT count(*)=1 AND count(*) FILTER(WHERE NOT is_locked AND start_date<=now() AND end_date>=now())=1 FROM public.accounting_periods WHERE tenant_id=${tenantId} AND period_code=to_char(now() AT TIME ZONE 'UTC','YYYY-MM')) AS period
   `);
   const rows=(Array.isArray(result)?result:(result as {rows?:unknown[]}).rows??[]) as BusinessPrerequisites[];
   return rows[0]??{admin:false,program:false,cohort:false,academic_users:false,finance_users:false,coa:false,period:false}; AND r.code='super_admin' AND r.is_privileged AND NOT r.can_approve_finance) AS admin,
    EXISTS(SELECT 1 FROM public.programs p JOIN public.curriculum_versions cv ON cv.program_id=p.id AND cv.version=p.current_version
      WHERE p.status='published' AND p.approved_by IS NOT NULL AND p.approved_at IS NOT NULL AND cv.status='approved' AND cv.approved_by IS NOT NULL AND cv.approved_at IS NOT NULL) AS program,
    EXISTS(SELECT 1 FROM public.cohorts c JOIN public.programs p ON p.id=c.program_id JOIN public.curriculum_versions cv ON cv.program_id=p.id AND cv.version=c.curriculum_version
      WHERE c.tenant_id=${tenantId} AND c.status='open' AND c.approved_by IS NOT NULL AND c.approved_budget_amount>0 AND c.start_date<c.end_date AND c.end_date>now() AND p.status='published' AND p.approved_by IS NOT NULL AND p.approved_at IS NOT NULL AND cv.status='approved' AND cv.approved_by IS NOT NULL AND cv.approved_at IS NOT NULL) AS cohort,
    EXISTS(SELECT 1 FROM public.tenant_memberships m JOIN public.users u ON u.id=m.user_id JOIN public.roles r ON r.id=m.role_id
      JOIN public.role_permissions rp ON rp.role_id=r.id JOIN public.permissions p ON p.id=rp.permission_id
      JOIN public.tenant_memberships n ON n.tenant_id=m.tenant_id AND n.user_id<>m.user_id JOIN public.users v ON v.id=n.user_id JOIN public.roles s ON s.id=n.role_id
      JOIN public.role_permissions sp ON sp.role_id=s.id JOIN public.permissions q ON q.id=sp.permission_id
      WHERE m.tenant_id=${tenantId} AND m.is_active AND n.is_active AND u.is_active AND v.is_active AND u.mfa_enabled AND v.mfa_enabled
      AND u.mfa_secret IS NOT NULL AND v.mfa_secret IS NOT NULL
      AND r.code='national_academic_manager' AND s.code='academy_director' AND r.is_privileged AND s.is_privileged
      AND p.code='academic:configure' AND q.code='academic:configure') AS academic_users,
    EXISTS(SELECT 1 FROM public.tenant_memberships m JOIN public.users u ON u.id=m.user_id JOIN public.roles r ON r.id=m.role_id
      JOIN public.role_permissions rp ON rp.role_id=r.id JOIN public.permissions p ON p.id=rp.permission_id
      JOIN public.tenant_memberships n ON n.tenant_id=m.tenant_id AND n.user_id<>m.user_id JOIN public.users v ON v.id=n.user_id JOIN public.roles s ON s.id=n.role_id
      JOIN public.role_permissions sp ON sp.role_id=s.id JOIN public.permissions q ON q.id=sp.permission_id
      WHERE m.tenant_id=${tenantId} AND m.is_active AND n.is_active AND u.is_active AND v.is_active AND u.mfa_enabled AND v.mfa_enabled
      AND r.code='national_finance_staff' AND NOT r.can_approve_finance AND p.code='finance:post' AND s.code='national_finance_manager' AND s.can_approve_finance AND s.approval_authority_limit>0 AND q.code='finance:approve') AS finance_users,
    (SELECT count(*)=6 FROM public.chart_of_accounts a JOIN (VALUES ('1101-CASH-BANK','asset','debit'),('1201-AR-TUITION','asset','debit'),('2101-TRAINER-PAYABLE','liability','credit'),('2301-DEFERRED-REVENUE','liability','credit'),('4101-TUITION-REVENUE','revenue','credit'),('5101-TRAINER-EXPENSE','expense','debit')) AS req(code,typ,balance) ON a.account_code=req.code AND a.account_type=req.typ AND a.normal_balance=req.balance WHERE a.is_active) AS coa,
    (SELECT count(*)=1 AND count(*) FILTER(WHERE NOT is_locked AND start_date<=now() AND end_date>=now())=1 FROM public.accounting_periods WHERE tenant_id=${tenantId} AND period_code=to_char(now() AT TIME ZONE 'UTC','YYYY-MM')) AS period
   `);
   const rows=(Array.isArray(result)?result:(result as {rows?:unknown[]}).rows??[]) as BusinessPrerequisites[];
   return rows[0]??{admin:false,program:false,cohort:false,academic_users:false,finance_users:false,coa:false,period:false}; AND u.mfa_secret<>v.mfa_secret
      AND r.code='national_academic_manager' AND s.code='academy_director' AND r.is_privileged AND s.is_privileged
      AND p.code='academic:configure' AND q.code='academic:configure') AS academic_users,
    EXISTS(SELECT 1 FROM public.tenant_memberships m JOIN public.users u ON u.id=m.user_id JOIN public.roles r ON r.id=m.role_id
      JOIN public.role_permissions rp ON rp.role_id=r.id JOIN public.permissions p ON p.id=rp.permission_id
      JOIN public.tenant_memberships n ON n.tenant_id=m.tenant_id AND n.user_id<>m.user_id JOIN public.users v ON v.id=n.user_id JOIN public.roles s ON s.id=n.role_id
      JOIN public.role_permissions sp ON sp.role_id=s.id JOIN public.permissions q ON q.id=sp.permission_id
      WHERE m.tenant_id=${tenantId} AND m.is_active AND n.is_active AND u.is_active AND v.is_active AND u.mfa_enabled AND v.mfa_enabled
      AND r.code='national_finance_staff' AND NOT r.can_approve_finance AND p.code='finance:post' AND s.code='national_finance_manager' AND s.can_approve_finance AND s.approval_authority_limit>0 AND q.code='finance:approve') AS finance_users,
    (SELECT count(*)=6 FROM public.chart_of_accounts a JOIN (VALUES ('1101-CASH-BANK','asset','debit'),('1201-AR-TUITION','asset','debit'),('2101-TRAINER-PAYABLE','liability','credit'),('2301-DEFERRED-REVENUE','liability','credit'),('4101-TUITION-REVENUE','revenue','credit'),('5101-TRAINER-EXPENSE','expense','debit')) AS req(code,typ,balance) ON a.account_code=req.code AND a.account_type=req.typ AND a.normal_balance=req.balance WHERE a.is_active) AS coa,
    (SELECT count(*)=1 AND count(*) FILTER(WHERE NOT is_locked AND start_date<=now() AND end_date>=now())=1 FROM public.accounting_periods WHERE tenant_id=${tenantId} AND period_code=to_char(now() AT TIME ZONE 'UTC','YYYY-MM')) AS period
   `);
   const rows=(Array.isArray(result)?result:(result as {rows?:unknown[]}).rows??[]) as BusinessPrerequisites[];
   return rows[0]??{admin:false,program:false,cohort:false,academic_users:false,finance_users:false,coa:false,period:false}; AND r.code='super_admin' AND r.is_privileged AND NOT r.can_approve_finance) AS admin,
    EXISTS(SELECT 1 FROM public.programs p JOIN public.curriculum_versions cv ON cv.program_id=p.id AND cv.version=p.current_version
      WHERE p.status='published' AND p.approved_by IS NOT NULL AND p.approved_at IS NOT NULL AND cv.status='approved' AND cv.approved_by IS NOT NULL AND cv.approved_at IS NOT NULL) AS program,
    EXISTS(SELECT 1 FROM public.cohorts c JOIN public.programs p ON p.id=c.program_id JOIN public.curriculum_versions cv ON cv.program_id=p.id AND cv.version=c.curriculum_version
      WHERE c.tenant_id=${tenantId} AND c.status='open' AND c.approved_by IS NOT NULL AND c.approved_budget_amount>0 AND c.start_date<c.end_date AND c.end_date>now() AND p.status='published' AND p.approved_by IS NOT NULL AND p.approved_at IS NOT NULL AND cv.status='approved' AND cv.approved_by IS NOT NULL AND cv.approved_at IS NOT NULL) AS cohort,
    EXISTS(SELECT 1 FROM public.tenant_memberships m JOIN public.users u ON u.id=m.user_id JOIN public.roles r ON r.id=m.role_id
      JOIN public.role_permissions rp ON rp.role_id=r.id JOIN public.permissions p ON p.id=rp.permission_id
      JOIN public.tenant_memberships n ON n.tenant_id=m.tenant_id AND n.user_id<>m.user_id JOIN public.users v ON v.id=n.user_id JOIN public.roles s ON s.id=n.role_id
      JOIN public.role_permissions sp ON sp.role_id=s.id JOIN public.permissions q ON q.id=sp.permission_id
      WHERE m.tenant_id=${tenantId} AND m.is_active AND n.is_active AND u.is_active AND v.is_active AND u.mfa_enabled AND v.mfa_enabled
      AND u.mfa_secret IS NOT NULL AND v.mfa_secret IS NOT NULL
      AND r.code='national_academic_manager' AND s.code='academy_director' AND r.is_privileged AND s.is_privileged
      AND p.code='academic:configure' AND q.code='academic:configure') AS academic_users,
    EXISTS(SELECT 1 FROM public.tenant_memberships m JOIN public.users u ON u.id=m.user_id JOIN public.roles r ON r.id=m.role_id
      JOIN public.role_permissions rp ON rp.role_id=r.id JOIN public.permissions p ON p.id=rp.permission_id
      JOIN public.tenant_memberships n ON n.tenant_id=m.tenant_id AND n.user_id<>m.user_id JOIN public.users v ON v.id=n.user_id JOIN public.roles s ON s.id=n.role_id
      JOIN public.role_permissions sp ON sp.role_id=s.id JOIN public.permissions q ON q.id=sp.permission_id
      WHERE m.tenant_id=${tenantId} AND m.is_active AND n.is_active AND u.is_active AND v.is_active AND u.mfa_enabled AND v.mfa_enabled
      AND r.code='national_finance_staff' AND NOT r.can_approve_finance AND p.code='finance:post' AND s.code='national_finance_manager' AND s.can_approve_finance AND s.approval_authority_limit>0 AND q.code='finance:approve') AS finance_users,
    (SELECT count(*)=6 FROM public.chart_of_accounts a JOIN (VALUES ('1101-CASH-BANK','asset','debit'),('1201-AR-TUITION','asset','debit'),('2101-TRAINER-PAYABLE','liability','credit'),('2301-DEFERRED-REVENUE','liability','credit'),('4101-TUITION-REVENUE','revenue','credit'),('5101-TRAINER-EXPENSE','expense','debit')) AS req(code,typ,balance) ON a.account_code=req.code AND a.account_type=req.typ AND a.normal_balance=req.balance WHERE a.is_active) AS coa,
    (SELECT count(*)=1 AND count(*) FILTER(WHERE NOT is_locked AND start_date<=now() AND end_date>=now())=1 FROM public.accounting_periods WHERE tenant_id=${tenantId} AND period_code=to_char(now() AT TIME ZONE 'UTC','YYYY-MM')) AS period
   `);
   const rows=(Array.isArray(result)?result:(result as {rows?:unknown[]}).rows??[]) as BusinessPrerequisites[];
   return rows[0]??{admin:false,program:false,cohort:false,academic_users:false,finance_users:false,coa:false,period:false}; AND u.mfa_secret<>v.mfa_secret
      AND r.code='national_finance_staff' AND NOT r.can_approve_finance AND p.code='finance:post' AND s.code='national_finance_manager' AND s.can_approve_finance AND s.approval_authority_limit>0 AND q.code='finance:approve') AS finance_users,
    (SELECT count(*)=6 FROM public.chart_of_accounts a JOIN (VALUES ('1101-CASH-BANK','asset','debit'),('1201-AR-TUITION','asset','debit'),('2101-TRAINER-PAYABLE','liability','credit'),('2301-DEFERRED-REVENUE','liability','credit'),('4101-TUITION-REVENUE','revenue','credit'),('5101-TRAINER-EXPENSE','expense','debit')) AS req(code,typ,balance) ON a.account_code=req.code AND a.account_type=req.typ AND a.normal_balance=req.balance WHERE a.is_active) AS coa,
    (SELECT count(*)=1 AND count(*) FILTER(WHERE NOT is_locked AND start_date<=now() AND end_date>=now())=1 FROM public.accounting_periods WHERE tenant_id=${tenantId} AND period_code=to_char(now() AT TIME ZONE 'UTC','YYYY-MM')) AS period
   `);
   const rows=(Array.isArray(result)?result:(result as {rows?:unknown[]}).rows??[]) as BusinessPrerequisites[];
   return rows[0]??{admin:false,program:false,cohort:false,academic_users:false,finance_users:false,coa:false,period:false}; AND r.code='super_admin' AND r.is_privileged AND NOT r.can_approve_finance) AS admin,
    EXISTS(SELECT 1 FROM public.programs p JOIN public.curriculum_versions cv ON cv.program_id=p.id AND cv.version=p.current_version
      WHERE p.status='published' AND p.approved_by IS NOT NULL AND p.approved_at IS NOT NULL AND cv.status='approved' AND cv.approved_by IS NOT NULL AND cv.approved_at IS NOT NULL) AS program,
    EXISTS(SELECT 1 FROM public.cohorts c JOIN public.programs p ON p.id=c.program_id JOIN public.curriculum_versions cv ON cv.program_id=p.id AND cv.version=c.curriculum_version
      WHERE c.tenant_id=${tenantId} AND c.status='open' AND c.approved_by IS NOT NULL AND c.approved_budget_amount>0 AND c.start_date<c.end_date AND c.end_date>now() AND p.status='published' AND p.approved_by IS NOT NULL AND p.approved_at IS NOT NULL AND cv.status='approved' AND cv.approved_by IS NOT NULL AND cv.approved_at IS NOT NULL) AS cohort,
    EXISTS(SELECT 1 FROM public.tenant_memberships m JOIN public.users u ON u.id=m.user_id JOIN public.roles r ON r.id=m.role_id
      JOIN public.role_permissions rp ON rp.role_id=r.id JOIN public.permissions p ON p.id=rp.permission_id
      JOIN public.tenant_memberships n ON n.tenant_id=m.tenant_id AND n.user_id<>m.user_id JOIN public.users v ON v.id=n.user_id JOIN public.roles s ON s.id=n.role_id
      JOIN public.role_permissions sp ON sp.role_id=s.id JOIN public.permissions q ON q.id=sp.permission_id
      WHERE m.tenant_id=${tenantId} AND m.is_active AND n.is_active AND u.is_active AND v.is_active AND u.mfa_enabled AND v.mfa_enabled
      AND u.mfa_secret IS NOT NULL AND v.mfa_secret IS NOT NULL
      AND r.code='national_academic_manager' AND s.code='academy_director' AND r.is_privileged AND s.is_privileged
      AND p.code='academic:configure' AND q.code='academic:configure') AS academic_users,
    EXISTS(SELECT 1 FROM public.tenant_memberships m JOIN public.users u ON u.id=m.user_id JOIN public.roles r ON r.id=m.role_id
      JOIN public.role_permissions rp ON rp.role_id=r.id JOIN public.permissions p ON p.id=rp.permission_id
      JOIN public.tenant_memberships n ON n.tenant_id=m.tenant_id AND n.user_id<>m.user_id JOIN public.users v ON v.id=n.user_id JOIN public.roles s ON s.id=n.role_id
      JOIN public.role_permissions sp ON sp.role_id=s.id JOIN public.permissions q ON q.id=sp.permission_id
      WHERE m.tenant_id=${tenantId} AND m.is_active AND n.is_active AND u.is_active AND v.is_active AND u.mfa_enabled AND v.mfa_enabled
      AND r.code='national_finance_staff' AND NOT r.can_approve_finance AND p.code='finance:post' AND s.code='national_finance_manager' AND s.can_approve_finance AND s.approval_authority_limit>0 AND q.code='finance:approve') AS finance_users,
    (SELECT count(*)=6 FROM public.chart_of_accounts a JOIN (VALUES ('1101-CASH-BANK','asset','debit'),('1201-AR-TUITION','asset','debit'),('2101-TRAINER-PAYABLE','liability','credit'),('2301-DEFERRED-REVENUE','liability','credit'),('4101-TUITION-REVENUE','revenue','credit'),('5101-TRAINER-EXPENSE','expense','debit')) AS req(code,typ,balance) ON a.account_code=req.code AND a.account_type=req.typ AND a.normal_balance=req.balance WHERE a.is_active) AS coa,
    (SELECT count(*)=1 AND count(*) FILTER(WHERE NOT is_locked AND start_date<=now() AND end_date>=now())=1 FROM public.accounting_periods WHERE tenant_id=${tenantId} AND period_code=to_char(now() AT TIME ZONE 'UTC','YYYY-MM')) AS period
   `);
   const rows=(Array.isArray(result)?result:(result as {rows?:unknown[]}).rows??[]) as BusinessPrerequisites[];
   return rows[0]??{admin:false,program:false,cohort:false,academic_users:false,finance_users:false,coa:false,period:false}; AND v.mfa_secret ~ '^[A-Z2-7]{32,128}
      AND r.code='national_academic_manager' AND s.code='academy_director' AND r.is_privileged AND s.is_privileged
      AND p.code='academic:configure' AND q.code='academic:configure') AS academic_users,
    EXISTS(SELECT 1 FROM public.tenant_memberships m JOIN public.users u ON u.id=m.user_id JOIN public.roles r ON r.id=m.role_id
      JOIN public.role_permissions rp ON rp.role_id=r.id JOIN public.permissions p ON p.id=rp.permission_id
      JOIN public.tenant_memberships n ON n.tenant_id=m.tenant_id AND n.user_id<>m.user_id JOIN public.users v ON v.id=n.user_id JOIN public.roles s ON s.id=n.role_id
      JOIN public.role_permissions sp ON sp.role_id=s.id JOIN public.permissions q ON q.id=sp.permission_id
      WHERE m.tenant_id=${tenantId} AND m.is_active AND n.is_active AND u.is_active AND v.is_active AND u.mfa_enabled AND v.mfa_enabled
      AND r.code='national_finance_staff' AND NOT r.can_approve_finance AND p.code='finance:post' AND s.code='national_finance_manager' AND s.can_approve_finance AND s.approval_authority_limit>0 AND q.code='finance:approve') AS finance_users,
    (SELECT count(*)=6 FROM public.chart_of_accounts a JOIN (VALUES ('1101-CASH-BANK','asset','debit'),('1201-AR-TUITION','asset','debit'),('2101-TRAINER-PAYABLE','liability','credit'),('2301-DEFERRED-REVENUE','liability','credit'),('4101-TUITION-REVENUE','revenue','credit'),('5101-TRAINER-EXPENSE','expense','debit')) AS req(code,typ,balance) ON a.account_code=req.code AND a.account_type=req.typ AND a.normal_balance=req.balance WHERE a.is_active) AS coa,
    (SELECT count(*)=1 AND count(*) FILTER(WHERE NOT is_locked AND start_date<=now() AND end_date>=now())=1 FROM public.accounting_periods WHERE tenant_id=${tenantId} AND period_code=to_char(now() AT TIME ZONE 'UTC','YYYY-MM')) AS period
   `);
   const rows=(Array.isArray(result)?result:(result as {rows?:unknown[]}).rows??[]) as BusinessPrerequisites[];
   return rows[0]??{admin:false,program:false,cohort:false,academic_users:false,finance_users:false,coa:false,period:false}; AND r.code='super_admin' AND r.is_privileged AND NOT r.can_approve_finance) AS admin,
    EXISTS(SELECT 1 FROM public.programs p JOIN public.curriculum_versions cv ON cv.program_id=p.id AND cv.version=p.current_version
      WHERE p.status='published' AND p.approved_by IS NOT NULL AND p.approved_at IS NOT NULL AND cv.status='approved' AND cv.approved_by IS NOT NULL AND cv.approved_at IS NOT NULL) AS program,
    EXISTS(SELECT 1 FROM public.cohorts c JOIN public.programs p ON p.id=c.program_id JOIN public.curriculum_versions cv ON cv.program_id=p.id AND cv.version=c.curriculum_version
      WHERE c.tenant_id=${tenantId} AND c.status='open' AND c.approved_by IS NOT NULL AND c.approved_budget_amount>0 AND c.start_date<c.end_date AND c.end_date>now() AND p.status='published' AND p.approved_by IS NOT NULL AND p.approved_at IS NOT NULL AND cv.status='approved' AND cv.approved_by IS NOT NULL AND cv.approved_at IS NOT NULL) AS cohort,
    EXISTS(SELECT 1 FROM public.tenant_memberships m JOIN public.users u ON u.id=m.user_id JOIN public.roles r ON r.id=m.role_id
      JOIN public.role_permissions rp ON rp.role_id=r.id JOIN public.permissions p ON p.id=rp.permission_id
      JOIN public.tenant_memberships n ON n.tenant_id=m.tenant_id AND n.user_id<>m.user_id JOIN public.users v ON v.id=n.user_id JOIN public.roles s ON s.id=n.role_id
      JOIN public.role_permissions sp ON sp.role_id=s.id JOIN public.permissions q ON q.id=sp.permission_id
      WHERE m.tenant_id=${tenantId} AND m.is_active AND n.is_active AND u.is_active AND v.is_active AND u.mfa_enabled AND v.mfa_enabled
      AND u.mfa_secret IS NOT NULL AND v.mfa_secret IS NOT NULL
      AND r.code='national_academic_manager' AND s.code='academy_director' AND r.is_privileged AND s.is_privileged
      AND p.code='academic:configure' AND q.code='academic:configure') AS academic_users,
    EXISTS(SELECT 1 FROM public.tenant_memberships m JOIN public.users u ON u.id=m.user_id JOIN public.roles r ON r.id=m.role_id
      JOIN public.role_permissions rp ON rp.role_id=r.id JOIN public.permissions p ON p.id=rp.permission_id
      JOIN public.tenant_memberships n ON n.tenant_id=m.tenant_id AND n.user_id<>m.user_id JOIN public.users v ON v.id=n.user_id JOIN public.roles s ON s.id=n.role_id
      JOIN public.role_permissions sp ON sp.role_id=s.id JOIN public.permissions q ON q.id=sp.permission_id
      WHERE m.tenant_id=${tenantId} AND m.is_active AND n.is_active AND u.is_active AND v.is_active AND u.mfa_enabled AND v.mfa_enabled
      AND r.code='national_finance_staff' AND NOT r.can_approve_finance AND p.code='finance:post' AND s.code='national_finance_manager' AND s.can_approve_finance AND s.approval_authority_limit>0 AND q.code='finance:approve') AS finance_users,
    (SELECT count(*)=6 FROM public.chart_of_accounts a JOIN (VALUES ('1101-CASH-BANK','asset','debit'),('1201-AR-TUITION','asset','debit'),('2101-TRAINER-PAYABLE','liability','credit'),('2301-DEFERRED-REVENUE','liability','credit'),('4101-TUITION-REVENUE','revenue','credit'),('5101-TRAINER-EXPENSE','expense','debit')) AS req(code,typ,balance) ON a.account_code=req.code AND a.account_type=req.typ AND a.normal_balance=req.balance WHERE a.is_active) AS coa,
    (SELECT count(*)=1 AND count(*) FILTER(WHERE NOT is_locked AND start_date<=now() AND end_date>=now())=1 FROM public.accounting_periods WHERE tenant_id=${tenantId} AND period_code=to_char(now() AT TIME ZONE 'UTC','YYYY-MM')) AS period
   `);
   const rows=(Array.isArray(result)?result:(result as {rows?:unknown[]}).rows??[]) as BusinessPrerequisites[];
   return rows[0]??{admin:false,program:false,cohort:false,academic_users:false,finance_users:false,coa:false,period:false}; AND u.mfa_secret<>v.mfa_secret
      AND r.code='national_academic_manager' AND s.code='academy_director' AND r.is_privileged AND s.is_privileged
      AND p.code='academic:configure' AND q.code='academic:configure') AS academic_users,
    EXISTS(SELECT 1 FROM public.tenant_memberships m JOIN public.users u ON u.id=m.user_id JOIN public.roles r ON r.id=m.role_id
      JOIN public.role_permissions rp ON rp.role_id=r.id JOIN public.permissions p ON p.id=rp.permission_id
      JOIN public.tenant_memberships n ON n.tenant_id=m.tenant_id AND n.user_id<>m.user_id JOIN public.users v ON v.id=n.user_id JOIN public.roles s ON s.id=n.role_id
      JOIN public.role_permissions sp ON sp.role_id=s.id JOIN public.permissions q ON q.id=sp.permission_id
      WHERE m.tenant_id=${tenantId} AND m.is_active AND n.is_active AND u.is_active AND v.is_active AND u.mfa_enabled AND v.mfa_enabled
      AND r.code='national_finance_staff' AND NOT r.can_approve_finance AND p.code='finance:post' AND s.code='national_finance_manager' AND s.can_approve_finance AND s.approval_authority_limit>0 AND q.code='finance:approve') AS finance_users,
    (SELECT count(*)=6 FROM public.chart_of_accounts a JOIN (VALUES ('1101-CASH-BANK','asset','debit'),('1201-AR-TUITION','asset','debit'),('2101-TRAINER-PAYABLE','liability','credit'),('2301-DEFERRED-REVENUE','liability','credit'),('4101-TUITION-REVENUE','revenue','credit'),('5101-TRAINER-EXPENSE','expense','debit')) AS req(code,typ,balance) ON a.account_code=req.code AND a.account_type=req.typ AND a.normal_balance=req.balance WHERE a.is_active) AS coa,
    (SELECT count(*)=1 AND count(*) FILTER(WHERE NOT is_locked AND start_date<=now() AND end_date>=now())=1 FROM public.accounting_periods WHERE tenant_id=${tenantId} AND period_code=to_char(now() AT TIME ZONE 'UTC','YYYY-MM')) AS period
   `);
   const rows=(Array.isArray(result)?result:(result as {rows?:unknown[]}).rows??[]) as BusinessPrerequisites[];
   return rows[0]??{admin:false,program:false,cohort:false,academic_users:false,finance_users:false,coa:false,period:false}; AND r.code='super_admin' AND r.is_privileged AND NOT r.can_approve_finance) AS admin,
    EXISTS(SELECT 1 FROM public.programs p JOIN public.curriculum_versions cv ON cv.program_id=p.id AND cv.version=p.current_version
      WHERE p.status='published' AND p.approved_by IS NOT NULL AND p.approved_at IS NOT NULL AND cv.status='approved' AND cv.approved_by IS NOT NULL AND cv.approved_at IS NOT NULL) AS program,
    EXISTS(SELECT 1 FROM public.cohorts c JOIN public.programs p ON p.id=c.program_id JOIN public.curriculum_versions cv ON cv.program_id=p.id AND cv.version=c.curriculum_version
      WHERE c.tenant_id=${tenantId} AND c.status='open' AND c.approved_by IS NOT NULL AND c.approved_budget_amount>0 AND c.start_date<c.end_date AND c.end_date>now() AND p.status='published' AND p.approved_by IS NOT NULL AND p.approved_at IS NOT NULL AND cv.status='approved' AND cv.approved_by IS NOT NULL AND cv.approved_at IS NOT NULL) AS cohort,
    EXISTS(SELECT 1 FROM public.tenant_memberships m JOIN public.users u ON u.id=m.user_id JOIN public.roles r ON r.id=m.role_id
      JOIN public.role_permissions rp ON rp.role_id=r.id JOIN public.permissions p ON p.id=rp.permission_id
      JOIN public.tenant_memberships n ON n.tenant_id=m.tenant_id AND n.user_id<>m.user_id JOIN public.users v ON v.id=n.user_id JOIN public.roles s ON s.id=n.role_id
      JOIN public.role_permissions sp ON sp.role_id=s.id JOIN public.permissions q ON q.id=sp.permission_id
      WHERE m.tenant_id=${tenantId} AND m.is_active AND n.is_active AND u.is_active AND v.is_active AND u.mfa_enabled AND v.mfa_enabled
      AND u.mfa_secret IS NOT NULL AND v.mfa_secret IS NOT NULL
      AND r.code='national_academic_manager' AND s.code='academy_director' AND r.is_privileged AND s.is_privileged
      AND p.code='academic:configure' AND q.code='academic:configure') AS academic_users,
    EXISTS(SELECT 1 FROM public.tenant_memberships m JOIN public.users u ON u.id=m.user_id JOIN public.roles r ON r.id=m.role_id
      JOIN public.role_permissions rp ON rp.role_id=r.id JOIN public.permissions p ON p.id=rp.permission_id
      JOIN public.tenant_memberships n ON n.tenant_id=m.tenant_id AND n.user_id<>m.user_id JOIN public.users v ON v.id=n.user_id JOIN public.roles s ON s.id=n.role_id
      JOIN public.role_permissions sp ON sp.role_id=s.id JOIN public.permissions q ON q.id=sp.permission_id
      WHERE m.tenant_id=${tenantId} AND m.is_active AND n.is_active AND u.is_active AND v.is_active AND u.mfa_enabled AND v.mfa_enabled
      AND r.code='national_finance_staff' AND NOT r.can_approve_finance AND p.code='finance:post' AND s.code='national_finance_manager' AND s.can_approve_finance AND s.approval_authority_limit>0 AND q.code='finance:approve') AS finance_users,
    (SELECT count(*)=6 FROM public.chart_of_accounts a JOIN (VALUES ('1101-CASH-BANK','asset','debit'),('1201-AR-TUITION','asset','debit'),('2101-TRAINER-PAYABLE','liability','credit'),('2301-DEFERRED-REVENUE','liability','credit'),('4101-TUITION-REVENUE','revenue','credit'),('5101-TRAINER-EXPENSE','expense','debit')) AS req(code,typ,balance) ON a.account_code=req.code AND a.account_type=req.typ AND a.normal_balance=req.balance WHERE a.is_active) AS coa,
    (SELECT count(*)=1 AND count(*) FILTER(WHERE NOT is_locked AND start_date<=now() AND end_date>=now())=1 FROM public.accounting_periods WHERE tenant_id=${tenantId} AND period_code=to_char(now() AT TIME ZONE 'UTC','YYYY-MM')) AS period
   `);
   const rows=(Array.isArray(result)?result:(result as {rows?:unknown[]}).rows??[]) as BusinessPrerequisites[];
   return rows[0]??{admin:false,program:false,cohort:false,academic_users:false,finance_users:false,coa:false,period:false};
}
