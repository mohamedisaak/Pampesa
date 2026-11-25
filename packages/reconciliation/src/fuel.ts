import Decimal from "decimal.js";
import { ReconciliationError } from "./errors";

export type MeterSegment = {
  openingReading: string;
  closingReading: string | null;
  sellingPrice: string | null;
};

export type NozzleValuation = {
  litres: Decimal;
  sales: Decimal;
  complete: boolean;
  flags: string[];
};

/** Litres dispensed on one meter segment. Closing below opening is rejected. */
export function litresDispensed(openingReading: string, closingReading: string): Decimal {
  const opening = new Decimal(openingReading);
  const closing = new Decimal(closingReading);
  if (closing.lt(opening)) {
    throw new ReconciliationError(
      "Closing reading cannot be less than opening reading"
    );
  }
  return closing.minus(opening);
}

/**
 * Litres across an authorised meter replacement.
 * The old meter and the new meter are separate segments. A drop with no event is rejected.
 */
export function litresAfterReplacement(input: {
  openingReading: string;
  readingBeforeReplacement: string;
  readingAfterReplacement: string;
  closingReading: string;
  replacementAuthorised: boolean;
}): Decimal {
  if (!input.replacementAuthorised) {
    throw new ReconciliationError(
      "Meter replacement requires an authorised replacement event"
    );
  }
  return litresDispensed(input.openingReading, input.readingBeforeReplacement).plus(
    litresDispensed(input.readingAfterReplacement, input.closingReading)
  );
}

export function valuePriceSegments(segments: MeterSegment[]): NozzleValuation {
  if (segments.length === 0) {
    return {
      litres: new Decimal(0),
      sales: new Decimal(0),
      complete: false,
      flags: ["missing_closing_reading"],
    };
  }

  let litres = new Decimal(0);
  let sales = new Decimal(0);

  for (const segment of segments) {
    if (segment.closingReading == null) {
      return {
        litres: new Decimal(0),
        sales: new Decimal(0),
        complete: false,
        flags: ["missing_closing_reading"],
      };
    }
    if (segment.sellingPrice == null) {
      return {
        litres: new Decimal(0),
        sales: new Decimal(0),
        complete: false,
        flags: ["missing_selling_price"],
      };
    }
    const segmentLitres = litresDispensed(segment.openingReading, segment.closingReading);
    litres = litres.plus(segmentLitres);
    sales = sales.plus(segmentLitres.times(segment.sellingPrice));
  }

  return { litres, sales, complete: true, flags: [] };
}

/**
 * Price changes split the meter. Without a boundary reading the shift is flagged
 * and sales are left unvalued — the closing price is not applied to the whole shift.
 */
export function valueNozzleSales(input: {
  segments: MeterSegment[];
  priceChanged: boolean;
}): NozzleValuation {
  if (input.priceChanged && input.segments.length < 2) {
    return {
      litres: new Decimal(0),
      sales: new Decimal(0),
      complete: false,
      flags: ["missing_price_boundary"],
    };
  }
  return valuePriceSegments(input.segments);
}
