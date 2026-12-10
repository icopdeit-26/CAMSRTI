-- Enforce one accounting period per tenant and period code.
-- Standard CREATE UNIQUE INDEX rejects existing duplicate groups atomically.
-- Never rewrite, merge, or delete historical financial records.
CREATE UNIQUE INDEX cams_accounting_period_tenant_code_uq
 ON public.accounting_periods (tenant_id, period_code);
