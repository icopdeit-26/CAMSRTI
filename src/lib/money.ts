import Decimal from 'decimal.js';

Decimal.set({
  precision: 28,
  rounding: Decimal.ROUND_HALF_UP,
});

export type NumericInput = string | number | Decimal;

export function D(value: NumericInput): Decimal {
  return new Decimal(value);
}

export function roundMoney(value: NumericInput): string {
  return D(value).toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2);
}

export function roundQty(value: NumericInput, places = 4): string {
  return D(value).toDecimalPlaces(places, Decimal.ROUND_HALF_UP).toFixed(places);
}

export function sumMoney(values: NumericInput[]): string {
  return roundMoney(values.reduce<Decimal>((acc, v) => acc.plus(D(v)), D(0)));
}

export function assertNonNegative(value: NumericInput, label: string): Decimal {
  const dec = D(value);
  if (dec.isNegative()) {
    throw new Error(`${label} cannot be negative (received ${dec.toFixed()})`);
  }
  return dec;
}

export function formatIDR(value: NumericInput): string {
  const num = Number(roundMoney(value));
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(num);
}
