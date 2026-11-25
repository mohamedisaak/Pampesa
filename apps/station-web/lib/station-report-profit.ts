import { fuelGrossProfit } from "@/lib/station-profit";
import type { PricedFuelProduct } from "@/lib/station-profit";
import type { OperationsReport } from "@/components/reports/reports-panel";

function num(value: string | number | undefined | null): number {
  if (value == null) return 0;
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : 0;
}

export type PeriodProfitSummary = {
  salesKes: number;
  litres: number;
  grossFuelProfit: number;
  operatingExpenses: number;
  netProfit: number;
  dateFrom: string;
  dateTo: string;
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
  };
}