import Decimal from "decimal.js";
import { ReconciliationError } from "./errors";

export type MpesaReconstructionInput = {
  openingBalance: string;
  closingBalance: string;
  /** Outgoing: banking and withdrawals */
  withdrawalsTotal: string;
  /** Outgoing: transaction fees */
  feesTotal: string;
  /** Incoming: non-fuel receipts (subtracted) */
  nonSalesReceiptsTotal: string;
  /** Incoming: customer debt payments for prior credit (subtracted) */
  debtPaymentsTotal: string;
  /** Other incoming non-sales adjustments (subtracted) */
  otherIncomingAdjustmentsTotal: string;
};

/**
 * Gross M-Pesa fuel collections for a shift.
 * Fuel M-Pesa = CB − OB + W + F − I − D − A
 */
export function calculateGrossMpesaFuelCollections(
  input: MpesaReconstructionInput
): Decimal {
  const ob = new Decimal(input.openingBalance);
  const cb = new Decimal(input.closingBalance);
  const w = new Decimal(input.withdrawalsTotal);
  const f = new Decimal(input.feesTotal);
  const i = new Decimal(input.nonSalesReceiptsTotal);
  const d = new Decimal(input.debtPaymentsTotal);
  const a = new Decimal(input.otherIncomingAdjustmentsTotal);

  return cb.minus(ob).plus(w).plus(f).minus(i).minus(d).minus(a);
}

export type TillMovementKind =
  | "withdrawal"
  | "fee"
  | "non_sales_receipt"
  | "debt_payment"
  | "other_incoming"
  | "cash_debt_payment"
  | "reversal";

export type TillMovement = {
  kind: TillMovementKind;
  amount: string;
  /**
   * Required for reversals.
   * Out adds the amount back (money left the till). In subtracts it (money returned).
   */
  direction?: "in" | "out";
};

export type MpesaReconstruction = {
  amount: Decimal | null;
  withdrawals: Decimal;
  fees: Decimal;
  nonSalesReceipts: Decimal;
  debtPayments: Decimal;
  otherIncoming: Decimal;
  /** Old debt paid in cash. Kept out of the M-Pesa formula. */
  cashDebtPayments: Decimal;
  flags: string[];
};

function addKind(total: Decimal, movement: TillMovement): Decimal {
  return total.plus(movement.amount);
}

/**
 * Fuel M-Pesa from the till ledger.
 * Fuel M-Pesa = CB − OB + W + F − I − D − A, with reversals signed by direction.
 * A withdrawal figure with no ledger row is rejected rather than trusted.
 */
export function reconstructMpesaFuel(input: {
  openingBalance: string | null;
  closingBalance: string | null;
  movements: TillMovement[];
  /** Optional claimed withdrawal total. Must be backed by ledger rows. */
  claimedWithdrawals?: string | null;
}): MpesaReconstruction {
  const flags: string[] = [];
  let withdrawals = new Decimal(0);
  let fees = new Decimal(0);
  let nonSalesReceipts = new Decimal(0);
  let debtPayments = new Decimal(0);
  let otherIncoming = new Decimal(0);
  let cashDebtPayments = new Decimal(0);
  let reversalOut = new Decimal(0);
  let reversalIn = new Decimal(0);

  for (const movement of input.movements) {
    if (new Decimal(movement.amount).lte(0)) {
      throw new ReconciliationError("Till movement amount must be positive");
    }
    switch (movement.kind) {
      case "withdrawal":
        withdrawals = addKind(withdrawals, movement);
        break;
      case "fee":
        fees = addKind(fees, movement);
        break;
      case "non_sales_receipt":
        nonSalesReceipts = addKind(nonSalesReceipts, movement);
        break;
      case "debt_payment":
        debtPayments = addKind(debtPayments, movement);
        break;
      case "other_incoming":
        otherIncoming = addKind(otherIncoming, movement);
        break;
      case "cash_debt_payment":
        cashDebtPayments = addKind(cashDebtPayments, movement);
        break;
      case "reversal":
        if (movement.direction !== "in" && movement.direction !== "out") {
          throw new ReconciliationError("Reversal requires a direction");
        }
        if (movement.direction === "out") reversalOut = reversalOut.plus(movement.amount);
        else reversalIn = reversalIn.plus(movement.amount);
        break;
      default: {
        const unreachable: never = movement.kind;
        throw new ReconciliationError(`Unknown till movement ${unreachable}`);
      }
    }
  }

  if (
    input.claimedWithdrawals != null &&
    !new Decimal(input.claimedWithdrawals).eq(withdrawals)
  ) {
    flags.push("withdrawal_without_till_movement");
  }

  if (input.openingBalance == null) flags.push("missing_mpesa_opening");
  if (input.closingBalance == null) flags.push("missing_mpesa_closing");

  const blocked =
    flags.includes("withdrawal_without_till_movement") ||
    flags.includes("missing_mpesa_opening") ||
    flags.includes("missing_mpesa_closing");

  const amount = blocked
    ? null
    : calculateGrossMpesaFuelCollections({
        openingBalance: input.openingBalance!,
        closingBalance: input.closingBalance!,
        withdrawalsTotal: withdrawals.plus(reversalOut).toFixed(2),
        feesTotal: fees.toFixed(2),
        nonSalesReceiptsTotal: nonSalesReceipts.toFixed(2),
        debtPaymentsTotal: debtPayments.toFixed(2),
        otherIncomingAdjustmentsTotal: otherIncoming.plus(reversalIn).toFixed(2),
      });

  return {
    amount,
    withdrawals,
    fees,
    nonSalesReceipts,
    debtPayments,
    otherIncoming,
    cashDebtPayments,
    flags,
  };
}