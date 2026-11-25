import { describe, expect, it } from "vitest";
import { moneySchema } from "./index";

describe("moneySchema", () => {
  it("accepts valid amounts", () => {
    expect(moneySchema.parse("1234.56")).toBe("1234.56");
    expect(moneySchema.parse("0")).toBe("0");
  });

  it("rejects invalid amounts", () => {
    expect(() => moneySchema.parse("12.345")).toThrow();
    expect(() => moneySchema.parse("abc")).toThrow();
  });
});