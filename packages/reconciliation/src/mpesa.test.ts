import { describe, expect, it } from "vitest";
import { calculateGrossMpesaFuelCollections } from "./mpesa";

/** Scenario from master spec §48 — multiple withdrawals and fees */
describe("calculateGrossMpesaFuelCollections", () => {
  it("matches spec §48: withdrawals and fees", () => {
    const result = calculateGrossMpesaFuelCollections({
      openingBalance: "50000",
      closingBalance: "72850",
      withdrawalsTotal: "15000",
      feesTotal: "150",
      nonSalesReceiptsTotal: "0",
      debtPaymentsTotal: "0",
      otherIncomingAdjustmentsTotal: "0",
    });

    expect(result.toFixed(2)).toBe("38000.00");
  });

  it("matches spec §49: old debt payment via M-Pesa", () => {
    const result = calculateGrossMpesaFuelCollections({
      openingBalance: "30000",
      closingBalance: "40000",
      withdrawalsTotal: "10000",
      feesTotal: "0",
      nonSalesReceiptsTotal: "0",
      debtPaymentsTotal: "5000",
      otherIncomingAdjustmentsTotal: "0",
    });

    expect(result.toFixed(2)).toBe("15000.00");
  });
});