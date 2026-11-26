import Decimal from 'decimal.js';
import { D, roundMoney, roundQty } from '@/lib/money';
import { DomainValidationError } from '@/lib/http/api';

/**
 * E08 — Trainer Credits Engine
 * Pure calculation & policy functions.
 * Note: Trainer Credits are internal professional contribution units,
 * NEVER electronic currency and NOT automatic financial payable.
 */
export interface CreditCalculationInput {
  activityQuantity: string | number;
  creditWeight: string | number;
  competencyMultiplier?: string | number;
  roleMultiplier?: string | number;
  specializationMultiplier?: string | number;
  levelMultiplier?: string | number;
  qualityMultiplier?: string | number;
  maxCreditsCap?: string | number | null;
}

export interface CreditCalculationOutput {
  activityQuantity: string;
  creditWeight: string;
  combinedMultiplier: string;
  approvedCredits: string;
  capped: boolean;
}

export function calculateTrainerCredits(input: CreditCalculationInput): CreditCalculationOutput {
  const qty = D(input.activityQuantity);
  const weight = D(input.creditWeight);
  if (qty.lte(0)) {
    throw new DomainValidationError('Activity quantity must be greater than zero.', 'INVALID_CREDIT_QTY');
  }
  if (weight.lte(0)) {
    throw new DomainValidationError('Credit weight must be greater than zero.', 'INVALID_CREDIT_WEIGHT');
  }

  const combinedMultiplier = D(input.competencyMultiplier ?? 1)
    .mul(D(input.roleMultiplier ?? 1))
    .mul(D(input.specializationMultiplier ?? 1))
    .mul(D(input.levelMultiplier ?? 1))
    .mul(D(input.qualityMultiplier ?? 1));

  if (combinedMultiplier.lte(0)) {
    throw new DomainValidationError('Combined multiplier must be positive.', 'INVALID_MULTIPLIER');
  }

  let credits = qty.mul(weight).mul(combinedMultiplier);
  let capped = false;
  if (input.maxCreditsCap !== null && input.maxCreditsCap !== undefined) {
    const cap = D(input.maxCreditsCap);
    if (credits.gt(cap)) {
      credits = cap;
      capped = true;
    }
  }

  return {
    activityQuantity: roundQty(qty, 4),
    creditWeight: roundQty(weight, 4),
    combinedMultiplier: roundQty(combinedMultiplier, 4),
    approvedCredits: roundQty(credits, 4),
    capped,
  };
}

/**
 * E09 — Trainer Mandays Engine
 * Formula: Actual Mandays = Approved Eligible Hours / Configured Hours per Manday
 * Preserves raw actual hours and prevents premature per-activity rounding overpayment.
 */
export type MandayRoundingRule = 'exact' | 'half_day_floor' | 'half_day_nearest' | 'full_day_floor';

export interface MandayCalculationInput {
  rawActualHours: string | number;
  eligibleHours: string | number;
  hoursPerManday?: string | number; // default 8.00
  roundingRule?: MandayRoundingRule;
}

export interface MandayCalculationOutput {
  rawActualHours: string;
  eligibleHours: string;
  hoursPerManday: string;
  unroundedMandays: string;
  computedMandays: string;
}

export function calculateTrainerMandays(input: MandayCalculationInput): MandayCalculationOutput {
  const raw = D(input.rawActualHours);
  const eligible = D(input.eligibleHours);
  const hoursPerManday = D(input.hoursPerManday ?? 8);

  if (raw.lt(0) || eligible.lt(0)) {
    throw new DomainValidationError('Hours cannot be negative.', 'INVALID_HOURS');
  }
  if (eligible.gt(raw)) {
    throw new DomainValidationError(
      'Eligible hours cannot exceed raw actual hours.',
      'ELIGIBLE_EXCEEDS_RAW'
    );
  }
  if (hoursPerManday.lte(0)) {
    throw new DomainValidationError('Configured hours per manday must be positive.', 'INVALID_MANDAY_CONFIG');
  }

  const exactMandays = eligible.div(hoursPerManday);
  const rule = input.roundingRule ?? 'exact';
  let finalMandays = exactMandays;

  if (rule === 'half_day_floor') {
    finalMandays = exactMandays.mul(2).floor().div(2);
  } else if (rule === 'half_day_nearest') {
    finalMandays = exactMandays.mul(2).toDecimalPlaces(0, Decimal.ROUND_HALF_UP).div(2);
  } else if (rule === 'full_day_floor') {
    finalMandays = exactMandays.floor();
  }

  return {
    rawActualHours: roundQty(raw, 2),
    eligibleHours: roundQty(eligible, 2),
    hoursPerManday: roundQty(hoursPerManday, 2),
    unroundedMandays: roundQty(exactMandays, 4),
    computedMandays: roundQty(finalMandays, 4),
  };
}

/**
 * E10 — Trainer Compensation Engine
 * Uses decimal.js exclusively (no IEEE-754 float errors).
 * Distinguishes taxable components vs non-taxable reimbursements.
 */
export interface FeeCalculationInput {
  approvedQuantity: string | number;
  approvedRate: string | number;
  roleMultiplier?: string | number;
  regionalAdjustment?: string | number;
  complexityAdjustment?: string | number;
  allowanceAmount?: string | number;
  incentiveAmount?: string | number;
  reimbursementAmount?: string | number; // non-taxable
  adjustmentAmount?: string | number; // deduction/correction subtracted from gross
  withholdingTaxRate?: string | number; // e.g. 0.025 (2.5%)
  otherDeductions?: string | number;
  isTaxable?: boolean;
}

export interface FeeCalculationOutput {
  combinedMultiplier: string;
  baseFee: string;
  adjustedFee: string;
  grossFee: string;
  taxableAmount: string;
  withholdingTax: string;
  netPayable: string;
}

export function calculateTrainerFee(input: FeeCalculationInput): FeeCalculationOutput {
  const qty = D(input.approvedQuantity);
  const rate = D(input.approvedRate);
  if (qty.lt(0) || rate.lt(0)) {
    throw new DomainValidationError('Quantity and rate must be non-negative.', 'INVALID_FEE_INPUT');
  }

  const allowance = D(input.allowanceAmount ?? 0);
  const incentive = D(input.incentiveAmount ?? 0);
  const reimbursement = D(input.reimbursementAmount ?? 0);
  const adjustment = D(input.adjustmentAmount ?? 0);
  const otherDeductions = D(input.otherDeductions ?? 0);
  const taxRate = D(input.withholdingTaxRate ?? 0);

  if (
    allowance.lt(0) ||
    incentive.lt(0) ||
    reimbursement.lt(0) ||
    adjustment.lt(0) ||
    otherDeductions.lt(0) ||
    taxRate.lt(0) ||
    taxRate.gt(1)
  ) {
    throw new DomainValidationError('Fee components and tax rate must be valid non-negative values.', 'INVALID_FEE_COMPONENTS');
  }

  const combinedMultiplier = D(input.roleMultiplier ?? 1)
    .mul(D(input.regionalAdjustment ?? 1))
    .mul(D(input.complexityAdjustment ?? 1));

  const baseFee = qty.mul(rate);
  const adjustedFee = baseFee.mul(combinedMultiplier);
  const grossFee = adjustedFee.plus(allowance).plus(incentive).plus(reimbursement).minus(adjustment);

  if (grossFee.lt(0)) {
    throw new DomainValidationError('Gross trainer fee cannot be negative after adjustments.', 'NEGATIVE_GROSS_FEE');
  }

  // Reimbursements are non-taxable; adjustedFee + allowance + incentive - adjustment are taxable when isTaxable=true
  const isTaxable = input.isTaxable ?? true;
  const rawTaxable = isTaxable ? grossFee.minus(reimbursement) : D(0);
  const taxableAmount = rawTaxable.lt(0) ? D(0) : rawTaxable;
  const withholdingTax = taxableAmount.mul(taxRate).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  const netPayable = grossFee.minus(withholdingTax).minus(otherDeductions);

  if (netPayable.lt(0)) {
    throw new DomainValidationError('Net payable cannot be negative.', 'NEGATIVE_NET_PAYABLE');
  }

  return {
    combinedMultiplier: roundQty(combinedMultiplier, 4),
    baseFee: roundMoney(baseFee),
    adjustedFee: roundMoney(adjustedFee),
    grossFee: roundMoney(grossFee),
    taxableAmount: roundMoney(taxableAmount),
    withholdingTax: roundMoney(withholdingTax),
    netPayable: roundMoney(netPayable),
  };
}

/**
 * Team Fee Pool Allocation with deterministic rounding reconciliation (Section 8.6):
 * Guarantees sum of allocations === approvedTeamFeePool exactly (to 2 decimals),
 * and never exceeds approvedTeamFeePool.
 */
export interface TeamPoolMemberWeight {
  trainerId: string;
  weight: string | number;
}

export interface TeamPoolAllocationResult {
  trainerId: string;
  weight: string;
  allocatedAmount: string;
}

export function allocateTeamFeePool(
  approvedTeamFeePool: string | number,
  members: TeamPoolMemberWeight[]
): TeamPoolAllocationResult[] {
  const pool = D(approvedTeamFeePool).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  if (pool.lte(0)) {
    throw new DomainValidationError('Approved team fee pool must be positive.', 'INVALID_POOL_AMOUNT');
  }
  if (members.length === 0) {
    throw new DomainValidationError('At least one team member is required for allocation.', 'EMPTY_TEAM');
  }

  const weights = members.map((m) => {
    const w = D(m.weight);
    if (w.lte(0)) {
      throw new DomainValidationError(`Weight for trainer ${m.trainerId} must be positive.`, 'INVALID_WEIGHT');
    }
    return { trainerId: m.trainerId, weight: w };
  });

  const totalWeight = weights.reduce((acc, m) => acc.plus(m.weight), D(0));

  // Floor each allocation to 2 decimal places (cents), then distribute remainder 0.01 sequentially by largest fractional residual
  const provisional = weights.map((m, idx) => {
    const exact = pool.mul(m.weight).div(totalWeight);
    const floored = exact.toDecimalPlaces(2, Decimal.ROUND_FLOOR);
    const residual = exact.minus(floored);
    return { idx, trainerId: m.trainerId, weight: m.weight, floored, residual };
  });

  const sumFloored = provisional.reduce((acc, p) => acc.plus(p.floored), D(0));
  let remainderCents = pool.minus(sumFloored).mul(100).toDecimalPlaces(0).toNumber();

  const sortedByResidual = [...provisional].sort((a, b) => {
    const cmp = b.residual.comparedTo(a.residual);
    return cmp !== 0 ? cmp : a.idx - b.idx;
  });

  const extraByIdx = new Map<number, number>();
  for (const item of sortedByResidual) {
    if (remainderCents <= 0) break;
    extraByIdx.set(item.idx, 1);
    remainderCents -= 1;
  }

  return provisional.map((p) => {
    const centAdd = D(extraByIdx.get(p.idx) ?? 0).div(100);
    return {
      trainerId: p.trainerId,
      weight: roundQty(p.weight, 4),
      allocatedAmount: roundMoney(p.floored.plus(centAdd)),
    };
  });
}

/**
 * Trainer Fee State Machine Transitions (Section 8.7)
 */
export const FEE_STATE_TRANSITIONS: Record<string, string[]> = {
  draft: ['submitted', 'cancelled'],
  submitted: ['academic_verified', 'rejected', 'disputed', 'cancelled'],
  academic_verified: ['timesheet_verified', 'rejected', 'disputed'],
  timesheet_verified: ['finance_verified', 'rejected', 'disputed'],
  finance_verified: ['approved', 'rejected', 'disputed'],
  approved: ['payable_posted', 'disputed', 'reversed'],
  payable_posted: ['payment_scheduled', 'disputed', 'reversed'],
  payment_scheduled: ['paid', 'disputed', 'reversed'],
  paid: ['reconciled', 'reversed'],
  reconciled: ['closed', 'reversed'],
  disputed: ['submitted', 'rejected', 'cancelled'],
  rejected: ['draft'],
  reversed: [],
  closed: [],
  cancelled: [],
};

export function assertValidFeeTransition(fromStatus: string, toStatus: string): void {
  const allowed = FEE_STATE_TRANSITIONS[fromStatus] ?? [];
  if (!allowed.includes(toStatus)) {
    throw new DomainValidationError(
      `Invalid trainer fee state transition: ${fromStatus} -> ${toStatus}`,
      'INVALID_FEE_TRANSITION'
    );
  }
}
