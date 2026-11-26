import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import Decimal from 'decimal.js';
import {
  calculateTrainerCredits,
  calculateTrainerMandays,
  calculateTrainerFee,
  allocateTeamFeePool,
  assertValidFeeTransition,
} from '@/engines/trainer-engine';
import {
  simulateProgramPricing,
  calculateClassProfitability,
  calculatePartnerSettlement,
  validateBalancedJournal,
} from '@/engines/finance-engine';

describe('E08/E09/E10 Trainer Core Calculation Engines', () => {
  it('calculates Trainer Credits accurately with policy multipliers and optional cap', () => {
    const res = calculateTrainerCredits({
      activityQuantity: 8,
      creditWeight: 1.5,
      competencyMultiplier: 1.1,
      roleMultiplier: 1.25,
    });
    expect(res.approvedCredits).toBe('16.5000');
    expect(res.capped).toBe(false);

    const capped = calculateTrainerCredits({
      activityQuantity: 20,
      creditWeight: 2,
      maxCreditsCap: 30,
    });
    expect(capped.approvedCredits).toBe('30.0000');
    expect(capped.capped).toBe(true);
  });

  it('computes partial mandays preserving raw actual hours without premature rounding', () => {
    const res = calculateTrainerMandays({
      rawActualHours: 6.5,
      eligibleHours: 6,
      hoursPerManday: 8,
      roundingRule: 'exact',
    });
    expect(res.rawActualHours).toBe('6.50');
    expect(res.eligibleHours).toBe('6.00');
    expect(res.computedMandays).toBe('0.7500');

    expect(() =>
      calculateTrainerMandays({ rawActualHours: 4, eligibleHours: 6 })
    ).toThrow(/cannot exceed raw actual hours/);
  });

  it('calculates Trainer Fee distinguishing taxable components vs non-taxable reimbursements', () => {
    const res = calculateTrainerFee({
      approvedQuantity: 2,
      approvedRate: '3500000.00',
      roleMultiplier: '1.15',
      allowanceAmount: '500000.00',
      reimbursementAmount: '300000.00', // non-taxable!
      adjustmentAmount: '50000.00',
      withholdingTaxRate: '0.025',
      isTaxable: true,
    });
    // Base = 7,000,000; Adjusted = 8,050,000; Gross = 8,050,000 + 500,000 + 300,000 - 50,000 = 8,800,000
    // Taxable = 8,800,000 - 300,000 = 8,500,000; Withholding (2.5%) = 212,500
    // Net Payable = 8,800,000 - 212,500 = 8,587,500
    expect(res.baseFee).toBe('7000000.00');
    expect(res.adjustedFee).toBe('8050000.00');
    expect(res.grossFee).toBe('8800000.00');
    expect(res.taxableAmount).toBe('8500000.00');
    expect(res.withholdingTax).toBe('212500.00');
    expect(res.netPayable).toBe('8587500.00');
  });

  it('PROPERTY: Team Fee Pool allocation always sums strictly to approved pool with zero rounding drift', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 100, max: 100_000_000 }),
        fc.array(fc.integer({ min: 1, max: 100 }), { minLength: 1, maxLength: 8 }),
        (poolCents, rawWeights) => {
          const poolStr = new Decimal(poolCents).div(100).toFixed(2);
          const members = rawWeights.map((w, idx) => ({
            trainerId: `TRN-${idx}`,
            weight: w,
          }));
          const allocations = allocateTeamFeePool(poolStr, members);
          const sum = allocations.reduce(
            (acc, a) => acc.plus(new Decimal(a.allocatedAmount)),
            new Decimal(0)
          );
          expect(sum.toFixed(2)).toBe(poolStr);
          for (const a of allocations) {
            expect(new Decimal(a.allocatedAmount).gte(0)).toBe(true);
          }
        }
      ),
      { numRuns: 100 }
    );
  });

  it('enforces valid Trainer Fee workflow state transitions', () => {
    expect(() => assertValidFeeTransition('draft', 'submitted')).not.toThrow();
    expect(() => assertValidFeeTransition('submitted', 'paid')).toThrow(/Invalid trainer fee state transition/);
  });
});

describe('E11/E13/E14/E15 Financial, Pricing & Settlement Engines', () => {
  it('simulates program pricing and break-even student count', () => {
    const sim = simulateProgramPricing({
      expectedStudents: 20,
      targetTuitionPerStudent: 15000000,
      trainerFeeTotal: 40000000,
      cyberLabCostPerStudent: 400000,
      facilityCostTotal: 10000000,
      marketingCostTotal: 10000000,
      salesCommissionRate: 0.05,
      partnerRevenueShareRate: 0.2,
      contingencyRate: 0.05,
    });
    expect(sim.netTuitionRevenue).toBe('300000000.00');
    expect(sim.breakEvenStudents).toBeGreaterThan(0);
    expect(sim.breakEvenStudents).toBeLessThan(20);
  });

  it('calculates Class Profitability contribution margin', () => {
    const pnl = calculateClassProfitability({
      recognizedRevenue: 200000000,
      revenueAdjustments: 10000000,
      trainerCost: 50000000,
      labCost: 10000000,
      eligiblePartnerCost: 38000000,
      salesCommission: 9500000,
    });
    expect(pnl.netClassRevenue).toBe('190000000.00');
    expect(pnl.classContribution).toBe('82500000.00');
    expect(pnl.contributionMarginPct).toBe('43.42');
  });

  it('computes partner settlement across commercial schemes', () => {
    const pct = calculatePartnerSettlement({
      scheme: 'eligible_net_collection_pct',
      eligibleCollectionAmount: 100000000,
      rateOrPct: 22.5,
    });
    expect(pct.netPayableAmount).toBe('22500000.00');

    const perStudent = calculatePartnerSettlement({
      scheme: 'fixed_per_student',
      eligibleCollectionAmount: 100000000,
      rateOrPct: 0,
      fixedFeeAmount: 1500000,
      studentCount: 15,
    });
    expect(perStudent.netPayableAmount).toBe('22500000.00');
  });

  it('rejects unbalanced journal entries', () => {
    expect(() =>
      validateBalancedJournal([
        { accountCode: '1101-CASH-BANK', debitAmount: 1000, creditAmount: 0 },
        { accountCode: '1201-AR-TUITION', debitAmount: 0, creditAmount: 999.99 },
      ])
    ).toThrow(/Unbalanced journal entry/);
  });
});
