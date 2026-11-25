import { describe, expect, it } from "vitest";
import { ALLOWED_MACHINE_NOZZLE_COUNTS, isAllowedNozzleCount } from "./index";

describe("machine nozzle counts", () => {
  it("allows only 1, 2, and 4", () => {
    expect(ALLOWED_MACHINE_NOZZLE_COUNTS).toEqual([1, 2, 4]);
    expect(isAllowedNozzleCount(1)).toBe(true);
    expect(isAllowedNozzleCount(2)).toBe(true);
    expect(isAllowedNozzleCount(4)).toBe(true);
    expect(isAllowedNozzleCount(3)).toBe(false);
  });
});