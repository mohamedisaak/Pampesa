import type { OperationsReport, PricedFuelProduct } from "@/lib/reports/types";

function num(value: string | number | undefined | null): number {
  if (value == null) return 0;
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : 0;
}

function averageBuyPricePerLitre(products: PricedFuelProduct[]): number {
  const buys = products
    .map((p) => p.buyPrice)
    .filter((b): b is number => b != null && Number.isFinite(b) && b >= 0);
  if (buys.length === 0) return 0;
  return buys.reduce((sum, b) => sum + b, 0) / buys.length;
}

function averageMarginPerLitre(products: PricedFuelProduct[]): number {
  const margins = products
    .filter((p) => p.sellPrice != null && p.buyPrice != null)
    .map((p) => (p.sellPrice ?? 0) - (p.buyPrice ?? 0));
  if (margins.length === 0) return 0;
  return margins.reduce((sum, m) => sum + m, 0) / margins.length;
}

function fuelGrossProfit(salesKes: number, litres: number, products: PricedFuelProduct[]): number {
  if (litres <= 0) return 0;
  const avgBuy = averageBuyPricePerLitre(products);
  if (avgBuy > 0 && salesKes > 0) return salesKes - litres * avgBuy;
  return litres * averageMarginPerLitre(products);
}

export type PeriodProfitSummary = {
  salesKes: number;
  litres: number;
  grossFuelProfit: number;
  operatingExpenses: number;
  netProfit: number;
  dateFrom: string;
  dateTo: string;
  mpesaFuel: number;
  creditSales: number;
};

export function profitFromOperationsReport(
  report: OperationsReport,
  products: PricedFuelProduct[]
): PeriodProfitSummary {
  const salesKes = num(report.sales.total_fuel_sales);
  const litres = num(report.sales.total_litres);
  const grossFuelProfit = fuelGrossProfit(salesKes, litres, products);
  const operatingExpenses = report.expenses_by_category.reduce(
    (sum, row) => sum + num(row.paid_amount) + num(row.approved_amount),
    0
  );
  return {
    dateFrom: report.date_from,
    dateTo: report.date_to,
    salesKes,
    litres,
    grossFuelProfit,
    operatingExpenses,
    netProfit: grossFuelProfit - operatingExpenses,
    mpesaFuel: num(report.sales.mpesa_fuel),
    creditSales: num(report.sales.credit_sales),
  };
}