# Trainer Management, Credits, Mandays & Compensation Specification

## Separation of Concepts (`src/engines/trainer-engine.ts` & `trainer-service.ts`)

1. **Academic Credits (`programs.academic_credits`):** Student learning credit units.
2. **Trainer Credits (`trainer_credit_ledger`):** Internal professional contribution unit (`Approved Credits = Activity Quantity × Credit Weight × Combined Multipliers`). Not e-money and not automatic financial payable.
3. **Teaching Mandays (`trainer_timesheets.computed_mandays`):** `Eligible Hours / Configured Hours per Manday` (default 8.00). Raw actual hours are always preserved to prevent premature rounding overpayment.
4. **Trainer Fee (`trainer_fee_calculations`):** Contractual monetary payable using `decimal.js` precision, computed from immutable `rate_card_snapshot`:
   - `Base Fee = Approved Quantity × Approved Rate`
   - `Adjusted Fee = Base Fee × Role Multiplier × Regional Adjustment × Complexity Adjustment`
   - `Gross Fee = Adjusted Fee + Allowance + Incentive + Reimbursement − Adjustments`
   - `Taxable Amount = Gross Fee − Non-Taxable Reimbursement` (when `isTaxable = true`)
   - `Net Payable = Gross Fee − Withholding Tax − Other Deductions`

## Team Fee Pool Allocation (`allocateTeamFeePool`)

Uses floor-to-cent allocation plus largest-remainder cent distribution so `SUM(individual allocations) === approvedTeamFeePool` with zero rounding drift (verified with 100-run `fast-check` property-based tests).

## Controls Enforced

- Zero double-booking overlap across cohorts (`TRAINER_DOUBLE_BOOKING`)
- Expired/unverified certification block (`TRAINER_CERT_EXPIRED`)
- Monthly workload ceiling (`WORKLOAD_THRESHOLD_EXCEEDED`)
- Cohort budget overrun check (`BUDGET_OVERRUN`)
- Self-approval prohibition (`SELF_APPROVAL_PROHIBITED`)
- Idempotent payment posting & overpayment block (`TRAINER_OVERPAYMENT`)
