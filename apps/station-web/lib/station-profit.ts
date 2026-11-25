/** Fuel station profit: margin per litre minus operating expenses. */

export type PricedFuelProduct = {
  sellPrice: number | null;
  buyPrice: number | null;
};

/** Average buy price across active fuels with both prices set. */
export function averageBuyPricePerLitre(products: PricedFuelProduct[]): number {
  const buys = products
    .map((p) => p.buyPrice)
    .filter((b): b is number => b != null && Number.isFinite(b) && b >= 0);
  if (buys.length === 0) return 0;
  return buys.reduce((sum, b) => sum + b, 0) / buys.length;
}

/** Average (sell − buy) margin per litre when both prices exist. */
export function averageMarginPerLitre(products: PricedFuelProduct[]): number {
  const margins = products
    .filter((p) => p.sellPrice != null && p.buyPrice != null)
    .map((p) => (p.sellPrice ?? 0) - (p.buyPrice ?? 0));
  if (margins.length === 0) return 0;
  return margins.reduce((sum, m) => sum + m, 0) / margins.length;
}

/**
 * Gross fuel profit ≈ litres sold × (sell − buy), or sales revenue minus cost at buy price.
 */
export function fuelGrossProfit(salesKes: number, litres: number, products: PricedFuelProduct[]): number {
  if (litres <= 0) return 0;
  const avgBuy = averageBuyPricePerLitre(products);
  if (avgBuy > 0 && salesKes > 0) {
    return salesKes - litres * avgBuy;
  }
  return litres * averageMarginPerLitre(products);
}

/** After wages, utilities, repairs, and other running costs. */
export function netFuelProfit(grossFuelProfit: number, operatingExpenses: number): number {
  return grossFuelProfit - operatingExpenses;
}

export function totalCustomerDebt(receivable: number, openingCustomerDebt: number): number {
  return Math.max(0, receivable) + Math.max(0, openingCustomerDebt);
}

/** Debt owed to fuel suppliers only (opening setup + unpaid fuel supplier bills). */
export function fuelSupplierDebtOwed(
  openingSupplierDebt: number,
  unpaidFuelSupplierExpenses: number
): number {
  return Math.max(0, openingSupplierDebt) + Math.max(0, unpaidFuelSupplierExpenses);
}