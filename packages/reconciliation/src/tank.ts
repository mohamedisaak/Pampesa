import Decimal from "decimal.js";

/**
 * Expected closing stock.
 * Credit volume is already inside nozzle dispensing and must not be passed again.
 */
export function expectedTankClosing(input: {
  opening: string;
  deliveries?: string;
  transfersIn?: string;
  transfersOut?: string;
  nozzleDispensing: string;
  /** Signed litres. Positive adds stock, negative removes it. */
  adjustments?: string;
}): Decimal {
  return new Decimal(input.opening)
    .plus(input.deliveries ?? "0")
    .plus(input.transfersIn ?? "0")
    .minus(input.transfersOut ?? "0")
    .minus(input.nozzleDispensing)
    .plus(input.adjustments ?? "0");
}

/** Tank variance = physical closing dip − expected closing stock. */
export function tankVariance(actualClosing: string, expectedClosing: Decimal): Decimal {
  return new Decimal(actualClosing).minus(expectedClosing);
}
