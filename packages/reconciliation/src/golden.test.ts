import { describe, expect, it } from "vitest";
import { ReconciliationError } from "./errors";
import { litresAfterReplacement, litresDispensed, valueNozzleSales } from "./fuel";
import { reconcileNozzleTimeline } from "./handover";
import {
  assertNewClientMutation,
  assertNoConcurrentOpenShift,
  assertShiftTransition,
} from "./lifecycle";
import { reconstructMpesaFuel, type TillMovement } from "./mpesa";
import { reconcileShift, type NozzleReconciliationInput } from "./reconcile";
import { expectedTankClosing, tankVariance } from "./tank";

function nozzle(
  attendantId: string,
  fuelProduct: string,
  opening: string,
  closing: string,
  price: string,
  extra: Partial<NozzleReconciliationInput> = {}
): NozzleReconciliationInput {
  return {
    nozzleId: `${attendantId}-${fuelProduct}-${opening}`,
    attendantId,
    fuelProduct,
    priceChanged: false,
    segments: [{ openingReading: opening, closingReading: closing, sellingPrice: price }],
    ...extra,
  };
}

const section48Movements: TillMovement[] = [
  { kind: "withdrawal", amount: "10000" },
  { kind: "withdrawal", amount: "5000" },
  { kind: "fee", amount: "100" },
  { kind: "fee", amount: "50" },
];

describe("reconciliation golden suite", () => {
  it("1. one attendant, one nozzle", () => {
    const result = reconcileShift({
      nozzles: [nozzle("a", "petrol", "1000", "1100", "232")],
      openingMpesa: "0",
      closingMpesa: "0",
      movements: [],
      creditSales: [],
      actualCashCount: "23200.00",
    });
    expect(result.totalLitres).toBe("100.000");
    expect(result.totalFuelSales).toBe("23200.00");
    expect(result.expectedCash).toBe("23200.00");
    expect(result.outcome).toBe("balanced");
  });

  it("2. one attendant, two nozzles", () => {
    const result = reconcileShift({
      nozzles: [
        nozzle("a", "petrol", "0", "100", "232"),
        nozzle("a", "diesel", "0", "50", "233"),
      ],
      openingMpesa: "0",
      closingMpesa: "0",
      movements: [],
      creditSales: [],
      actualCashCount: "34850.00",
    });
    expect(result.totalLitres).toBe("150.000");
    expect(result.totalFuelSales).toBe("34850.00");
    expect(result.salesByAttendant.a).toBe("34850.00");
    expect(result.outcome).toBe("balanced");
  });

  it("3. one attendant, four nozzles", () => {
    const result = reconcileShift({
      nozzles: [
        nozzle("a", "petrol", "0", "100", "232"),
        nozzle("a", "diesel", "0", "40", "233"),
        nozzle("a", "petrol", "500", "560", "232"),
        nozzle("a", "diesel", "800", "820", "233"),
      ],
      openingMpesa: "0",
      closingMpesa: "0",
      movements: [],
      creditSales: [],
      actualCashCount: "51100.00",
    });
    expect(result.totalFuelSales).toBe("51100.00");
    expect(result.litresByProduct.petrol).toBe("160.000");
    expect(result.litresByProduct.diesel).toBe("60.000");
  });

  it("4 and 5. two attendants, four nozzles, different nozzles on one machine", () => {
    const result = reconcileShift({
      nozzles: [
        nozzle("a", "petrol", "0", "300", "232"),
        nozzle("a", "diesel", "0", "100", "233"),
        nozzle("b", "petrol", "0", "150", "232"),
        nozzle("b", "diesel", "0", "200", "233"),
      ],
      openingMpesa: "0",
      closingMpesa: "0",
      movements: [],
      creditSales: [],
      actualCashCount: "174300.00",
    });
    expect(result.salesByAttendant.a).toBe("92900.00");
    expect(result.salesByAttendant.b).toBe("81400.00");
    expect(result.totalFuelSales).toBe("174300.00");
    expect(result.litresByProduct.petrol).toBe("450.000");
    expect(result.litresByProduct.diesel).toBe("300.000");
    expect(result.totalLitres).toBe("750.000");
  });

  it("6. attendant handover", () => {
    const result = reconcileNozzleTimeline([
      {
        attendantId: "a",
        nozzleId: "n1",
        openingReading: "1000",
        closingReading: "1120",
        start: "2026-11-20T06:00:00Z",
        end: "2026-11-20T10:00:00Z",
        sellingPrice: "232",
      },
      {
        attendantId: "b",
        nozzleId: "n1",
        openingReading: "1120",
        closingReading: "1200",
        start: "2026-11-20T10:00:00Z",
        end: "2026-11-20T14:00:00Z",
        sellingPrice: "232",
      },
    ]);
    expect(result.flags).toEqual([]);
    expect(result.litresByAttendant.a).toBe("120.000");
    expect(result.litresByAttendant.b).toBe("80.000");
    expect(result.salesByAttendant.a).toBe("27840.00");
    expect(result.salesByAttendant.b).toBe("18560.00");
    expect(result.totalLitres).toBe("200.000");
    expect(result.totalSales).toBe("46400.00");
    expect(result.complete).toBe(true);
  });

  it("7. multiple handovers", () => {
    const chain = ["a", "b", "c"].map((attendantId, index) => ({
      attendantId,
      nozzleId: "n1",
      openingReading: String(1000 + index * 50),
      closingReading: String(1050 + index * 50),
      start: `2026-11-20T0${6 + index * 2}:00:00Z`,
      end: `2026-11-20T0${8 + index * 2}:00:00Z`,
      sellingPrice: "232",
    }));
    const result = reconcileNozzleTimeline(chain);
    expect(result.totalLitres).toBe("150.000");
    expect(result.totalSales).toBe("34800.00");
    expect(result.salesByAttendant).toEqual({
      a: "11600.00",
      b: "11600.00",
      c: "11600.00",
    });
    expect(result.flags).toEqual([]);
  });

  it("8. handover meter mismatch leaves the gap unassigned", () => {
    const result = reconcileNozzleTimeline([
      {
        attendantId: "a",
        nozzleId: "n1",
        openingReading: "1000",
        closingReading: "1120",
        start: "2026-11-20T06:00:00Z",
        end: "2026-11-20T10:00:00Z",
        sellingPrice: "232",
      },
      {
        attendantId: "b",
        nozzleId: "n1",
        openingReading: "1130",
        closingReading: "1200",
        start: "2026-11-20T10:00:00Z",
        end: "2026-11-20T14:00:00Z",
        sellingPrice: "232",
      },
    ]);
    expect(result.flags).toContain("handover_meter_mismatch");
    expect(result.unassignedLitres).toBe("10.000");
    expect(result.litresByAttendant.a).toBe("120.000");
    expect(result.litresByAttendant.b).toBe("70.000");
    expect(result.totalLitres).toBe("190.000");
  });

  it("9. handover gap is flagged", () => {
    const result = reconcileNozzleTimeline([
      {
        attendantId: "a",
        nozzleId: "n1",
        openingReading: "1000",
        closingReading: "1100",
        start: "2026-11-20T06:00:00Z",
        end: "2026-11-20T08:00:00Z",
        sellingPrice: "232",
      },
      {
        attendantId: "b",
        nozzleId: "n1",
        openingReading: "1100",
        closingReading: "1200",
        start: "2026-11-20T09:00:00Z",
        end: "2026-11-20T11:00:00Z",
        sellingPrice: "232",
      },
    ]);
    expect(result.flags).toContain("handover_gap");
    expect(result.unassignedLitres).toBe("0.000");
    expect(result.complete).toBe(false);
  });

  it("10. overlapping nozzle assignment is not allocated", () => {
    const result = reconcileNozzleTimeline([
      {
        attendantId: "a",
        nozzleId: "n1",
        openingReading: "1000",
        closingReading: "1100",
        start: "2026-11-20T06:00:00Z",
        end: "2026-11-20T12:00:00Z",
        sellingPrice: "232",
      },
      {
        attendantId: "b",
        nozzleId: "n1",
        openingReading: "1100",
        closingReading: "1200",
        start: "2026-11-20T10:00:00Z",
        end: "2026-11-20T14:00:00Z",
        sellingPrice: "232",
      },
    ]);
    expect(result.flags).toContain("overlapping_assignment");
    expect(result.totalLitres).toBe("0.000");
    expect(result.totalSales).toBe("0.00");
    expect(result.litresByAttendant).toEqual({});
  });

  it("11. credit sale stays inside nozzle litres", () => {
    const result = reconcileShift({
      nozzles: [nozzle("a", "petrol", "0", "300", "232")],
      openingMpesa: "50000",
      closingMpesa: "72850",
      movements: section48Movements,
      creditSales: [{ amount: "11600", litres: "50" }],
      actualCashCount: "20000",
    });
    expect(result.totalFuelSales).toBe("69600.00");
    expect(result.mpesaFuel).toBe("38000.00");
    expect(result.creditSales).toBe("11600.00");
    expect(result.creditLitres).toBe("50.000");
    expect(result.expectedCash).toBe("20000.00");
    expect(result.outcome).toBe("balanced");
    expect(result.litresByProduct.petrol).toBe("300.000");
    const tank = expectedTankClosing({ opening: "10000", nozzleDispensing: result.totalLitres });
    expect(tank.toFixed(3)).toBe("9700.000");
  });

  it("12. multiple credit sales add up", () => {
    const result = reconcileShift({
      nozzles: [nozzle("a", "petrol", "0", "100", "232")],
      openingMpesa: "0",
      closingMpesa: "0",
      movements: [],
      creditSales: [
        { amount: "4640", litres: "20" },
        { amount: "2320", litres: "10" },
      ],
      actualCashCount: "16240.00",
    });
    expect(result.creditSales).toBe("6960.00");
    expect(result.creditLitres).toBe("30.000");
    expect(result.expectedCash).toBe("16240.00");
    expect(result.outcome).toBe("balanced");
  });

  it("13. credit above the customer limit is not approved", () => {
    const result = reconcileShift({
      nozzles: [nozzle("a", "petrol", "0", "100", "232")],
      openingMpesa: "0",
      closingMpesa: "0",
      movements: [],
      creditSales: [{ amount: "10000", litres: "43.103", limit: "5000" }],
      actualCashCount: "23200",
    });
    expect(result.flags).toContain("credit_limit_exceeded");
    expect(result.creditSales).toBe("0.00");
    expect(result.outcome).toBe("incomplete");
    expect(result.totalFuelSales).toBeNull();
  });

  it("old debt paid by cash is added to expected cash and left out of M-Pesa", () => {
    const result = reconcileShift({
      nozzles: [nozzle("a", "petrol", "0", "100", "232")],
      openingMpesa: "0",
      closingMpesa: "0",
      movements: [{ kind: "cash_debt_payment", amount: "5000" }],
      creditSales: [],
      actualCashCount: "28200",
    });
    expect(result.mpesaFuel).toBe("0.00");
    expect(result.totalFuelSales).toBe("23200.00");
    expect(result.expectedCash).toBe("28200.00");
    expect(result.outcome).toBe("balanced");
  });

  it("14. old debt paid by M-Pesa is not a new fuel sale", () => {
    const result = reconcileShift({
      nozzles: [nozzle("a", "petrol", "0", "75", "200")],
      openingMpesa: "30000",
      closingMpesa: "40000",
      movements: [
        { kind: "withdrawal", amount: "10000" },
        { kind: "debt_payment", amount: "5000" },
      ],
      creditSales: [],
      actualCashCount: "0",
    });
    expect(result.mpesaFuel).toBe("15000.00");
    expect(result.debtPayments).toBe("5000.00");
    expect(result.totalFuelSales).toBe("15000.00");
    expect(result.expectedCash).toBe("0.00");
    expect(result.outcome).toBe("balanced");
  });

  it("15 and 16. multiple withdrawals and fees reconstruct §48", () => {
    const mpesa = reconstructMpesaFuel({
      openingBalance: "50000",
      closingBalance: "72850",
      movements: section48Movements,
    });
    expect(mpesa.amount?.toFixed(2)).toBe("38000.00");
    expect(mpesa.withdrawals.toFixed(2)).toBe("15000.00");
    expect(mpesa.fees.toFixed(2)).toBe("150.00");
    expect(mpesa.amount?.minus(mpesa.withdrawals).minus(mpesa.fees).toFixed(2)).toBe("22850.00");
  });

  it("17. a withdrawal claim without a till movement is rejected", () => {
    const mpesa = reconstructMpesaFuel({
      openingBalance: "1000",
      closingBalance: "1000",
      movements: [],
      claimedWithdrawals: "500",
    });
    expect(mpesa.flags).toContain("withdrawal_without_till_movement");
    expect(mpesa.amount).toBeNull();
  });

  it("18. missing M-Pesa closing balance is flagged", () => {
    const mpesa = reconstructMpesaFuel({
      openingBalance: "1000",
      closingBalance: null,
      movements: [],
    });
    expect(mpesa.flags).toContain("missing_mpesa_closing");
    expect(mpesa.amount).toBeNull();
  });

  it("19 and 20. opening and closing balances both enter the formula", () => {
    const higherClose = reconstructMpesaFuel({
      openingBalance: "1000",
      closingBalance: "4000",
      movements: [],
    });
    const higherOpen = reconstructMpesaFuel({
      openingBalance: "4000",
      closingBalance: "1000",
      movements: [],
    });
    expect(higherClose.amount?.toFixed(2)).toBe("3000.00");
    expect(higherOpen.amount?.toFixed(2)).toBe("-3000.00");
  });

  it("21. incoming non-sales receipts are subtracted", () => {
    const mpesa = reconstructMpesaFuel({
      openingBalance: "10000",
      closingBalance: "18000",
      movements: [{ kind: "non_sales_receipt", amount: "3000" }],
    });
    expect(mpesa.amount?.toFixed(2)).toBe("5000.00");
    expect(mpesa.nonSalesReceipts.toFixed(2)).toBe("3000.00");
  });

  it("22. a reversal is signed by direction", () => {
    const mpesa = reconstructMpesaFuel({
      openingBalance: "10000",
      closingBalance: "10000",
      movements: [
        { kind: "withdrawal", amount: "1000" },
        { kind: "reversal", amount: "1000", direction: "in" },
      ],
    });
    expect(mpesa.amount?.toFixed(2)).toBe("0.00");
  });

  it("23. a price change uses the boundary reading", () => {
    const valued = valueNozzleSales({
      priceChanged: true,
      segments: [
        { openingReading: "1000", closingReading: "1100", sellingPrice: "232" },
        { openingReading: "1100", closingReading: "1250", sellingPrice: "235" },
      ],
    });
    expect(valued.litres.toFixed(3)).toBe("250.000");
    expect(valued.sales.toFixed(2)).toBe("58450.00");
    expect(valued.flags).toEqual([]);
  });

  it("24. a price change without a boundary is flagged and not priced at the close", () => {
    const valued = valueNozzleSales({
      priceChanged: true,
      segments: [{ openingReading: "1000", closingReading: "1250", sellingPrice: "235" }],
    });
    expect(valued.complete).toBe(false);
    expect(valued.flags).toContain("missing_price_boundary");
    expect(valued.sales.toFixed(2)).toBe("0.00");
  });

  it("25. petrol and diesel tanks stay separate", () => {
    const petrol = expectedTankClosing({ opening: "8000", nozzleDispensing: "450" });
    const diesel = expectedTankClosing({ opening: "9000", nozzleDispensing: "300" });
    expect(petrol.toFixed(3)).toBe("7550.000");
    expect(diesel.toFixed(3)).toBe("8700.000");
  });

  it("26. a delivery increases expected closing stock", () => {
    const expected = expectedTankClosing({
      opening: "5000",
      deliveries: "10000",
      nozzleDispensing: "450",
    });
    expect(expected.toFixed(3)).toBe("14550.000");
  });

  it("27. an authorised tank adjustment is applied once", () => {
    const expected = expectedTankClosing({
      opening: "5000",
      nozzleDispensing: "100",
      adjustments: "-25",
    });
    expect(expected.toFixed(3)).toBe("4875.000");
  });

  it("28. tank variance is physical dip minus expected stock", () => {
    const expected = expectedTankClosing({ opening: "5000", nozzleDispensing: "300" });
    expect(tankVariance("4680", expected).toFixed(3)).toBe("-20.000");
  });

  it("29. cash shortage", () => {
    const result = reconcileShift({
      nozzles: [nozzle("a", "petrol", "0", "100", "232")],
      openingMpesa: "0",
      closingMpesa: "0",
      movements: [],
      creditSales: [],
      actualCashCount: "23000",
    });
    expect(result.cashVariance).toBe("-200.00");
    expect(result.outcome).toBe("shortage");
  });

  it("30. cash surplus", () => {
    const result = reconcileShift({
      nozzles: [nozzle("a", "petrol", "0", "100", "232")],
      openingMpesa: "0",
      closingMpesa: "0",
      movements: [],
      creditSales: [],
      actualCashCount: "23300",
    });
    expect(result.cashVariance).toBe("100.00");
    expect(result.outcome).toBe("surplus");
  });

  it("31. M-Pesa shortage against the reconstruction", () => {
    const result = reconcileShift({
      nozzles: [nozzle("a", "petrol", "0", "100", "232")],
      openingMpesa: "0",
      closingMpesa: "15000",
      movements: [],
      statedMpesaFuel: "14000",
      creditSales: [],
      actualCashCount: "8200",
    });
    expect(result.mpesaFuel).toBe("15000.00");
    expect(result.mpesaOutcome).toBe("shortage");
  });

  it("32. M-Pesa surplus against the reconstruction", () => {
    const result = reconcileShift({
      nozzles: [nozzle("a", "petrol", "0", "100", "232")],
      openingMpesa: "0",
      closingMpesa: "15000",
      movements: [],
      statedMpesaFuel: "16000",
      creditSales: [],
      actualCashCount: "8200",
    });
    expect(result.mpesaOutcome).toBe("surplus");
  });

  it("33. zero variance", () => {
    const result = reconcileShift({
      nozzles: [nozzle("a", "petrol", "0", "100", "232")],
      openingMpesa: "0",
      closingMpesa: "10000",
      movements: [],
      statedMpesaFuel: "10000",
      creditSales: [],
      actualCashCount: "13200",
    });
    expect(result.cashVariance).toBe("0.00");
    expect(result.outcome).toBe("balanced");
    expect(result.mpesaOutcome).toBe("balanced");
  });

  it("34. shift approval follows the lifecycle", () => {
    expect(() => assertShiftTransition("submitted", "approved")).not.toThrow();
    expect(() => assertShiftTransition("open", "approved")).toThrow(ReconciliationError);
  });

  it("35. a shift locks only after approval", () => {
    expect(() => assertShiftTransition("approved", "locked")).not.toThrow();
    expect(() => assertShiftTransition("submitted", "locked")).toThrow(ReconciliationError);
  });

  it("36. reopening is only from approved or locked", () => {
    expect(() => assertShiftTransition("locked", "reopened")).not.toThrow();
    expect(() => assertShiftTransition("approved", "reopened")).not.toThrow();
    expect(() => assertShiftTransition("open", "reopened")).toThrow(ReconciliationError);
  });

  it("37. a second open shift for the same attendant conflicts", () => {
    expect(() => assertNoConcurrentOpenShift(0)).not.toThrow();
    expect(() => assertNoConcurrentOpenShift(1)).toThrow(/Concurrent shift conflict/);
  });

  it("38. a repeated offline client id is rejected", () => {
    expect(() => assertNewClientMutation(["abc"], "abc")).toThrow(/Duplicate offline transaction/);
    expect(() => assertNewClientMutation(["abc"], "def")).not.toThrow();
  });

  it("39. a result contains only the readings it was given", () => {
    const stationA = reconcileShift({
      nozzles: [nozzle("employee-a", "petrol", "0", "10", "200")],
      openingMpesa: "0",
      closingMpesa: "0",
      movements: [],
      creditSales: [],
      actualCashCount: "2000",
    });
    expect(stationA.salesByAttendant["employee-a"]).toBe("2000.00");
    expect(stationA.salesByAttendant["employee-b"]).toBeUndefined();
    expect(stationA.totalFuelSales).toBe("2000.00");
  });

  it("40. approval cannot be skipped by calling the calculator", () => {
    expect(() => assertShiftTransition("open", "locked")).toThrow(ReconciliationError);
    expect(() => assertShiftTransition("draft", "approved")).toThrow(ReconciliationError);
  });

  it("rejects a falling meter with no replacement event", () => {
    expect(() => litresDispensed("1200", "1100")).toThrow(/cannot be less than opening/);
    expect(
      litresAfterReplacement({
        openingReading: "9900",
        readingBeforeReplacement: "10000",
        readingAfterReplacement: "10",
        closingReading: "40",
        replacementAuthorised: true,
      }).toFixed(3)
    ).toBe("130.000");
    expect(() =>
      litresAfterReplacement({
        openingReading: "9900",
        readingBeforeReplacement: "10000",
        readingAfterReplacement: "10",
        closingReading: "40",
        replacementAuthorised: false,
      })
    ).toThrow(/authorised replacement/);
  });

  it("51. combined shift: two attendants, credit, till movements, price boundary", () => {
    const result = reconcileShift({
      nozzles: [
        {
          nozzleId: "n1",
          attendantId: "a",
          fuelProduct: "petrol",
          priceChanged: true,
          segments: [
            { openingReading: "10000", closingReading: "10200", sellingPrice: "232" },
            { openingReading: "10200", closingReading: "10300", sellingPrice: "232" },
          ],
        },
        nozzle("a", "diesel", "5000", "5100", "233"),
        nozzle("b", "petrol", "20000", "20150", "232"),
        nozzle("b", "diesel", "15000", "15200", "233"),
      ],
      openingMpesa: "0",
      closingMpesa: "0",
      movements: [],
      creditSales: [{ amount: "11600", litres: "50" }],
      actualCashCount: "162700",
    });

    expect(result.salesByAttendant.a).toBe("92900.00");
    expect(result.salesByAttendant.b).toBe("81400.00");
    expect(result.totalFuelSales).toBe("174300.00");
    expect(result.litresByProduct.petrol).toBe("450.000");
    expect(result.litresByProduct.diesel).toBe("300.000");
    expect(result.creditSales).toBe("11600.00");
    expect(result.expectedCash).toBe("162700.00");
    expect(result.outcome).toBe("balanced");

    const attendantA = reconcileShift({
      nozzles: [
        {
          nozzleId: "n1",
          attendantId: "a",
          fuelProduct: "petrol",
          priceChanged: true,
          segments: [
            { openingReading: "10000", closingReading: "10200", sellingPrice: "232" },
            { openingReading: "10200", closingReading: "10300", sellingPrice: "232" },
          ],
        },
        nozzle("a", "diesel", "5000", "5100", "233"),
      ],
      openingMpesa: "50000",
      closingMpesa: "87750",
      movements: section48Movements,
      creditSales: [{ amount: "11600", litres: "50" }],
      actualCashCount: "28400",
      tankChecks: [
        { fuelProduct: "petrol", opening: "10000", actualClosing: "9700" },
        { fuelProduct: "diesel", opening: "8000", actualClosing: "7900" },
      ],
    });
    expect(attendantA.mpesaFuel).toBe("52900.00");
    expect(attendantA.withdrawals).toBe("15000.00");
    expect(attendantA.fees).toBe("150.00");
    expect(attendantA.totalFuelSales).toBe("92900.00");
    expect(attendantA.expectedCash).toBe("28400.00");
    expect(attendantA.outcome).toBe("balanced");
    expect(attendantA.tankVarianceByProduct.petrol).toBe("0.000");
    expect(attendantA.tankVarianceByProduct.diesel).toBe("0.000");

    const attendantB = reconcileShift({
      nozzles: [
        nozzle("b", "petrol", "20000", "20150", "232"),
        nozzle("b", "diesel", "15000", "15200", "233"),
      ],
      openingMpesa: "20000",
      closingMpesa: "71400",
      movements: [],
      creditSales: [],
      actualCashCount: "30000",
    });
    expect(attendantB.mpesaFuel).toBe("51400.00");
    expect(attendantB.totalFuelSales).toBe("81400.00");
    expect(attendantB.expectedCash).toBe("30000.00");
    expect(attendantB.outcome).toBe("balanced");

    expect(
      Number(attendantA.totalFuelSales) + Number(attendantB.totalFuelSales)
    ).toBe(174300);
  });
});
