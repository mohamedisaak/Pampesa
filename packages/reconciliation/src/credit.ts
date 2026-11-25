import Decimal from "decimal.js";

export type CreditLine = {
  amount: string;
  litres: string;
  /** When set, an amount above the limit is not accepted as approved credit. */
  limit?: string | null;
};

export function approvedCredit(lines: CreditLine[]): {
  amount: Decimal;
  litres: Decimal;
  flags: string[];
} {
  let amount = new Decimal(0);
  let litres = new Decimal(0);
  const flags: string[] = [];

  for (const line of lines) {
    if (line.limit != null && new Decimal(line.amount).gt(line.limit)) {
      flags.push("credit_limit_exceeded");
      continue;
    }
    amount = amount.plus(line.amount);
    litres = litres.plus(line.litres);
  }

  return { amount, litres, flags };
}
