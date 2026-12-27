import Decimal from 'decimal.js';
import { D, roundMoney } from '@/lib/money';
import { DomainValidationError } from '@/lib/http/api';

/**
 * E11 — Pricing & Margin Simulation Engine (M24)
 * Accounts for all 17 cost & margin drivers required in Section 6 M24.
 */
export interface PricingSimulationInput {
  expectedStudents: number;
  targetTuitionPerStudent: string | number;
  trainerFeeTotal: string | number;
  labInstructorFeeTotal?: string | number;
  teachingAssistantFeeTotal?: string | number;
  assessorFeeTotal?: string | number;
  trainerDevelopmentFee?: string | number;
  cyberLabCostPerStudent?: string | number;
  facilityCostTotal?: string | number;
  learningMaterialCostPerStudent?: string | number;
  marketingCostTotal?: string | number;
  salesCommissionRate?: string | number; // decimal e.g. 0.05
  partnerRevenueShareRate?: string | number; // decimal e.g. 0.20
  administrationCostTotal?: string | number;
  certificationCostPerStudent?: string | number;
  paymentProcessingRate?: string | number; // decimal e.g. 0.015
  contingencyRate?: string | number; // decimal e.g. 0.05
  applicableTaxRate?: string | number; // decimal e.g. 0.11 (PPN)
}

export interface PricingSimulationOutput {
  grossTuitionRevenue: string;
  taxAmount: string;
  netTuitionRevenue: string;
  totalDirectAndVariableCost: string;
  contingencyReserve: string;
  totalCostWithContingency: string;
  projectedContribution: string;
  projectedMarginPct: string;
  breakEvenStudents: number;
}

export function simulateProgramPricing(input: PricingSimulationInput): PricingSimulationOutput {
  if (input.expectedStudents <= 0) {
    throw new DomainValidationError('Expected students must be at least 1.', 'INVALID_STUDENT_COUNT');
  }
  const n = D(input.expectedStudents);
  const tuition = D(input.targetTuitionPerStudent);
  const grossRevenue = n.mul(tuition);
  const taxRate = D(input.applicableTaxRate ?? 0);
  const taxAmount = grossRevenue.mul(taxRate);
  const netRevenue = grossRevenue; // assuming tuition quoted excl. VAT or VAT passed through

  const fixedCosts = D(input.trainerFeeTotal)
    .plus(D(input.labInstructorFeeTotal ?? 0))
    .plus(D(input.teachingAssistantFeeTotal ?? 0))
    .plus(D(input.assessorFeeTotal ?? 0))
    .plus(D(input.trainerDevelopmentFee ?? 0))
    .plus(D(input.facilityCostTotal ?? 0))
    .plus(D(input.marketingCostTotal ?? 0))
    .plus(D(input.administrationCostTotal ?? 0));

  const perStudentDirectCost = D(input.cyberLabCostPerStudent ?? 0)
    .plus(D(input.learningMaterialCostPerStudent ?? 0))
    .plus(D(input.certificationCostPerStudent ?? 0));

  const variableRevenueRate = D(input.salesCommissionRate ?? 0)
    .plus(D(input.partnerRevenueShareRate ?? 0))
    .plus(D(input.paymentProcessingRate ?? 0));

  const variableCosts = n.mul(perStudentDirectCost).plus(netRevenue.mul(variableRevenueRate));
  const baseTotalCost = fixedCosts.plus(variableCosts);
  const contingencyReserve = baseTotalCost.mul(D(input.contingencyRate ?? 0));
  const totalCostWithContingency = baseTotalCost.plus(contingencyReserve);
  const projectedContribution = netRevenue.minus(totalCostWithContingency);
  const projectedMarginPct = netRevenue.gt(0)
    ? projectedContribution.div(netRevenue).mul(100)
    : D(0);

  // Unit contribution per student after variable costs + contingency on variable costs
  const unitVariableWithContingency = perStudentDirectCost
    .plus(tuition.mul(variableRevenueRate))
    .mul(D(1).plus(D(input.contingencyRate ?? 0)));
  const unitContribution = tuition.minus(unitVariableWithContingency);
  const fixedWithContingency = fixedCosts.mul(D(1).plus(D(input.contingencyRate ?? 0)));
  const breakEvenStudents = unitContribution.gt(0)
    ? fixedWithContingency.div(unitContribution).ceil().toNumber()
    : Number.MAX_SAFE_INTEGER;

  return {
    grossTuitionRevenue: roundMoney(grossRevenue),
    taxAmount: roundMoney(taxAmount),
    netTuitionRevenue: roundMoney(netRevenue),
    totalDirectAndVariableCost: roundMoney(baseTotalCost),
    contingencyReserve: roundMoney(contingencyReserve),
    totalCostWithContingency: roundMoney(totalCostWithContingency),
    projectedContribution: roundMoney(projectedContribution),
    projectedMarginPct: roundMoney(projectedMarginPct),
    breakEvenStudents,
  };
}

/**
 * E13 — Class Profitability Engine (Section 11.1)
 * Formula:
 *   Net Class Revenue = Recognized Revenue - Revenue Adjustments
 *   Direct Class Cost = Trainer + Lab + Facility + Learning Material + Certification + Other Direct
 *   Class Contribution = Net Class Revenue - Direct Class Cost - Partner Cost - Sales Commission - Other Variable
 *   Contribution Margin = (Class Contribution / Net Class Revenue) * 100%
 */
export interface ClassProfitabilityInput {
  recognizedRevenue: string | number;
  revenueAdjustments?: string | number;
  trainerCost: string | number;
  labCost?: string | number;
  facilityCost?: string | number;
  learningMaterialCost?: string | number;
  certificationCost?: string | number;
  otherDirectCost?: string | number;
  eligiblePartnerCost?: string | number;
  salesCommission?: string | number;
  otherVariableCost?: string | number;
}

export interface ClassProfitabilityOutput {
  netClassRevenue: string;
  directClassCost: string;
  variableAndPartnerCost: string;
  classContribution: string;
  contributionMarginPct: string;
}

export function calculateClassProfitability(
  input: ClassProfitabilityInput
): ClassProfitabilityOutput {
  const netClassRevenue = D(input.recognizedRevenue).minus(D(input.revenueAdjustments ?? 0));
  const directClassCost = D(input.trainerCost)
    .plus(D(input.labCost ?? 0))
    .plus(D(input.facilityCost ?? 0))
    .plus(D(input.learningMaterialCost ?? 0))
    .plus(D(input.certificationCost ?? 0))
    .plus(D(input.otherDirectCost ?? 0));

  const variableAndPartnerCost = D(input.eligiblePartnerCost ?? 0)
    .plus(D(input.salesCommission ?? 0))
    .plus(D(input.otherVariableCost ?? 0));

  const classContribution = netClassRevenue.minus(directClassCost).minus(variableAndPartnerCost);
  const contributionMarginPct = netClassRevenue.gt(0)
    ? classContribution.div(netClassRevenue).mul(100)
    : D(0);

  return {
    netClassRevenue: roundMoney(netClassRevenue),
    directClassCost: roundMoney(directClassCost),
    variableAndPartnerCost: roundMoney(variableAndPartnerCost),
    classContribution: roundMoney(classContribution),
    contributionMarginPct: roundMoney(contributionMarginPct),
  };
}

/**
 * E14 — Partner Settlement & Revenue Sharing Engine (M27)
 */
export type PartnerSettlementScheme =
  | 'gross_pct'
  | 'eligible_net_collection_pct'
  | 'fixed_per_student'
  | 'fixed_per_class'
  | 'tiered'
  | 'delivery_fee'
  | 'profit_sharing'
  | 'hybrid';

export interface PartnerSettlementInput {
  scheme: PartnerSettlementScheme;
  eligibleCollectionAmount: string | number;
  rateOrPct: string | number; // e.g. 20.00 for 20%
  fixedFeeAmount?: string | number;
  studentCount?: number;
  adjustmentAmount?: string | number;
}

export function calculatePartnerSettlement(input: PartnerSettlementInput): {
  grossShareAmount: string;
  adjustmentAmount: string;
  netPayableAmount: string;
} {
  const collection = D(input.eligibleCollectionAmount);
  const rate = D(input.rateOrPct);
  const fixed = D(input.fixedFeeAmount ?? 0);
  const students = D(input.studentCount ?? 0);
  const adjustment = D(input.adjustmentAmount ?? 0);

  if (collection.lt(0) || rate.lt(0) || fixed.lt(0)) {
    throw new DomainValidationError('Settlement inputs cannot be negative.', 'INVALID_SETTLEMENT_INPUT');
  }

  let gross = D(0);
  switch (input.scheme) {
    case 'gross_pct':
    case 'eligible_net_collection_pct':
    case 'profit_sharing':
    case 'tiered':
      gross = collection.mul(rate).div(100);
      break;
    case 'fixed_per_student':
      gross = fixed.mul(students);
      break;
    case 'fixed_per_class':
    case 'delivery_fee':
      gross = fixed;
      break;
    case 'hybrid':
      gross = collection.mul(rate).div(100).plus(fixed);
      break;
  }

  const netPayable = gross.plus(adjustment);
  if (netPayable.lt(0)) {
    throw new DomainValidationError('Net partner settlement payable cannot be negative.', 'NEGATIVE_SETTLEMENT');
  }

  return {
    grossShareAmount: roundMoney(gross),
    adjustmentAmount: roundMoney(adjustment),
    netPayableAmount: roundMoney(netPayable),
  };
}

/**
 * E15 — Balanced Journal Validation
 */
export interface JournalLineInput {
  accountCode: string;
  costCenterId?: string | null;
  debitAmount: string | number;
  creditAmount: string | number;
  memo?: string;
}

export function validateBalancedJournal(lines: JournalLineInput[]): {
  totalDebit: string;
  totalCredit: string;
} {
  if (lines.length < 2) {
    throw new DomainValidationError('Journal entry must have at least 2 lines.', 'JOURNAL_TOO_FEW_LINES');
  }

  let totalDebit = D(0);
  let totalCredit = D(0);

  for (const line of lines) {
    const debit = D(line.debitAmount);
    const credit = D(line.creditAmount);
    if (!debit.isFinite() || !credit.isFinite() || !debit.eq(debit.toDecimalPlaces(2)) || !credit.eq(credit.toDecimalPlaces(2))) {
      throw new DomainValidationError('Journal amounts must be finite and have at most two decimal places.', 'INVALID_JOURNAL_PRECISION');
    }
    if (debit.lt(0) || credit.lt(0)) {
      throw new DomainValidationError('Journal debit/credit amounts cannot be negative.', 'NEGATIVE_JOURNAL_LINE');
    }
    if (debit.gt(0) && credit.gt(0)) {
      throw new DomainValidationError(
        `Journal line for account ${line.accountCode} cannot have both debit and credit > 0.`,
        'AMBIGUOUS_JOURNAL_LINE'
      );
    }
    if (debit.eq(0) && credit.eq(0)) {
      throw new DomainValidationError(
        `Journal line for account ${line.accountCode} cannot be zero on both sides.`,
        'ZERO_JOURNAL_LINE'
      );
    }
    totalDebit = totalDebit.plus(debit);
    totalCredit = totalCredit.plus(credit);
  }

  const dRounded = totalDebit.toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  const cRounded = totalCredit.toDecimalPlaces(2, Decimal.ROUND_HALF_UP);

  if (!dRounded.eq(cRounded)) {
    throw new DomainValidationError(
      `Unbalanced journal entry: total debit (${dRounded.toFixed(2)}) != total credit (${cRounded.toFixed(2)}).`,
      'UNBALANCED_JOURNAL'
    );
  }

  return {
    totalDebit: roundMoney(dRounded),
    totalCredit: roundMoney(cRounded),
  };
}
