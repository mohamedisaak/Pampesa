import Decimal from "decimal.js";

export type VarianceOutcome = "balanced" | "shortage" | "surplus" | "incomplete";

/**
 * Expected cash from fuel sales after non-cash payments.
 * Cash collected for an old debt is added by the caller. It is not part of this formula.
 */
export function expectedCash(input: {
  totalFuelSales: string;
  mpesaFuel: string;
  creditSales: string;
  otherNonCash: string;
}): Decimal {
  return new Decimal(input.totalFuelSales)
    .minus(input.mpesaFuel)
    .minus(input.creditSales)
    .minus(input.otherNonCash);
}

/** Cash variance = counted cash − expected cash. Negative is a shortage. */
export function cashVariance(actualCashCount: string, expected: Decimal): Decimal {
  return new Decimal(actualCashCount).minus(expected);
}

export function varianceOutcome(variance: Decimal | null): VarianceOutcome {
  if (variance == null) return "incomplete";
  if (variance.isZero()) return "balanced";
  if (variance.isNegative()) return "shortage";
  return "surplus";
}
