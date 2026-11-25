import Decimal from "decimal.js";
import { cashVariance, expectedCash, varianceOutcome, type VarianceOutcome } from "./cash";
import { approvedCredit, type CreditLine } from "./credit";
import { valueNozzleSales, type MeterSegment } from "./fuel";
import { reconstructMpesaFuel, type TillMovement } from "./mpesa";
import { expectedTankClosing, tankVariance } from "./tank";

export type NozzleReconciliationInput = {
  nozzleId: string;
  attendantId: string;
  fuelProduct: string;
  segments: MeterSegment[];
  priceChanged: boolean;
};

export type TankCheckInput = {
  fuelProduct: string;
  opening: string;
  actualClosing: string;
  deliveries?: string;
  transfersIn?: string;
  transfersOut?: string;
  adjustments?: string;
};

export type ShiftReconciliationInput = {
  nozzles: NozzleReconciliationInput[];
  openingMpesa: string | null;
  closingMpesa: string | null;
  movements: TillMovement[];
  claimedWithdrawals?: string | null;
  /** A manually stated fuel M-Pesa figure, compared with the reconstruction. */
  statedMpesaFuel?: string | null;
  creditSales: CreditLine[];
  otherNonCash?: string;
  actualCashCount: string | null;
  tankChecks?: TankCheckInput[];
};

export type ShiftReconciliation = {
  totalLitres: string;
  totalFuelSales: string | null;
  mpesaFuel: string | null;
  withdrawals: string;
  fees: string;
  debtPayments: string;
  creditSales: string;
  creditLitres: string;
  otherNonCash: string;
  expectedCash: string | null;
  actualCashCount: string | null;
  cashVariance: string | null;
  outcome: VarianceOutcome;
  mpesaOutcome: VarianceOutcome;
  flags: string[];
  litresByAttendant: Record<string, string>;
  salesByAttendant: Record<string, string>;
  litresByProduct: Record<string, string>;
  tankVarianceByProduct: Record<string, string>;
};

function money(value: Decimal | null): string | null {
  return value == null ? null : value.toFixed(2);
}

/**
 * Official shift reconciliation.
 * Callers pass source readings and ledger rows. This function does not accept a pre-built total.
 */
export function reconcileShift(input: ShiftReconciliationInput): ShiftReconciliation {
  const flags: string[] = [];
  let totalLitres = new Decimal(0);
  let totalSales = new Decimal(0);
  let salesComplete = true;
  const litresByAttendant = new Map<string, Decimal>();
  const salesByAttendant = new Map<string, Decimal>();
  const litresByProduct = new Map<string, Decimal>();

  for (const nozzle of input.nozzles) {
    const valued = valueNozzleSales({
      segments: nozzle.segments,
      priceChanged: nozzle.priceChanged,
    });
    flags.push(...valued.flags);
    if (!valued.complete) {
      salesComplete = false;
      continue;
    }
    totalLitres = totalLitres.plus(valued.litres);
    totalSales = totalSales.plus(valued.sales);
    litresByAttendant.set(
      nozzle.attendantId,
      (litresByAttendant.get(nozzle.attendantId) ?? new Decimal(0)).plus(valued.litres)
    );
    salesByAttendant.set(
      nozzle.attendantId,
      (salesByAttendant.get(nozzle.attendantId) ?? new Decimal(0)).plus(valued.sales)
    );
    litresByProduct.set(
      nozzle.fuelProduct,
      (litresByProduct.get(nozzle.fuelProduct) ?? new Decimal(0)).plus(valued.litres)
    );
  }

  const mpesa = reconstructMpesaFuel({
    openingBalance: input.openingMpesa,
    closingBalance: input.closingMpesa,
    movements: input.movements,
    claimedWithdrawals: input.claimedWithdrawals,
  });
  flags.push(...mpesa.flags);

  const credit = approvedCredit(input.creditSales);
  flags.push(...credit.flags);
  if (credit.flags.length > 0) salesComplete = false;

  const other = new Decimal(input.otherNonCash ?? "0");
  const mpesaReady = mpesa.amount != null;

  let expected: Decimal | null = null;
  let variance: Decimal | null = null;
  if (salesComplete && mpesaReady) {
    expected = expectedCash({
      totalFuelSales: totalSales.toFixed(2),
      mpesaFuel: mpesa.amount!.toFixed(2),
      creditSales: credit.amount.toFixed(2),
      otherNonCash: other.toFixed(2),
    }).plus(mpesa.cashDebtPayments);
    if (input.actualCashCount == null) {
      flags.push("missing_cash_count");
    } else {
      variance = cashVariance(input.actualCashCount, expected);
    }
  }

  let mpesaOutcome: VarianceOutcome = "incomplete";
  if (mpesa.amount != null) {
    const stated = input.statedMpesaFuel == null ? mpesa.amount : new Decimal(input.statedMpesaFuel);
    mpesaOutcome = varianceOutcome(stated.minus(mpesa.amount));
  }

  const tankVarianceByProduct: Record<string, string> = {};
  for (const tank of input.tankChecks ?? []) {
    const dispensed = litresByProduct.get(tank.fuelProduct) ?? new Decimal(0);
    const expectedClosing = expectedTankClosing({
      opening: tank.opening,
      deliveries: tank.deliveries,
      transfersIn: tank.transfersIn,
      transfersOut: tank.transfersOut,
      nozzleDispensing: dispensed.toFixed(3),
      adjustments: tank.adjustments,
    });
    tankVarianceByProduct[tank.fuelProduct] = tankVariance(
      tank.actualClosing,
      expectedClosing
    ).toFixed(3);
  }

  const toRecord = (map: Map<string, Decimal>, digits: number) => {
    const record: Record<string, string> = {};
    for (const [key, value] of map) record[key] = value.toFixed(digits);
    return record;
  };

  return {
    totalLitres: totalLitres.toFixed(3),
    totalFuelSales: salesComplete ? totalSales.toFixed(2) : null,
    mpesaFuel: money(mpesa.amount),
    withdrawals: mpesa.withdrawals.toFixed(2),
    fees: mpesa.fees.toFixed(2),
    debtPayments: mpesa.debtPayments.toFixed(2),
    creditSales: credit.amount.toFixed(2),
    creditLitres: credit.litres.toFixed(3),
    otherNonCash: other.toFixed(2),
    expectedCash: money(expected),
    actualCashCount: input.actualCashCount,
    cashVariance: money(variance),
    outcome: varianceOutcome(variance),
    mpesaOutcome,
    flags,
    litresByAttendant: toRecord(litresByAttendant, 3),
    salesByAttendant: toRecord(salesByAttendant, 2),
    litresByProduct: toRecord(litresByProduct, 3),
    tankVarianceByProduct,
  };
}
