import Decimal from "decimal.js";
import { litresDispensed } from "./fuel";

export type NozzlePeriod = {
  attendantId: string;
  nozzleId: string;
  openingReading: string;
  closingReading: string | null;
  /** ISO timestamps. A null end means the assignment is still open. */
  start: string;
  end: string | null;
  sellingPrice: string;
};

export type HandoverResult = {
  litresByAttendant: Record<string, string>;
  salesByAttendant: Record<string, string>;
  totalLitres: string;
  totalSales: string;
  /** Litres between mismatched readings. Not allocated to either attendant. */
  unassignedLitres: string;
  flags: string[];
  complete: boolean;
};

function rangesOverlap(
  aStart: string,
  aEnd: string | null,
  bStart: string,
  bEnd: string | null
): boolean {
  const aEndMs = aEnd ? Date.parse(aEnd) : Number.POSITIVE_INFINITY;
  const bEndMs = bEnd ? Date.parse(bEnd) : Number.POSITIVE_INFINITY;
  return Date.parse(aStart) < bEndMs && Date.parse(bStart) < aEndMs;
}

/**
 * Attribute nozzle litres across attendants.
 * A missing handover reading, a meter mismatch, a time gap, or an overlap is flagged.
 * Unexplained litres are not given to either attendant.
 */
export function reconcileNozzleTimeline(periods: NozzlePeriod[]): HandoverResult {
  const flags: string[] = [];
  const litres = new Map<string, Decimal>();
  const sales = new Map<string, Decimal>();
  let unassigned = new Decimal(0);
  let complete = true;

  const byNozzle = new Map<string, NozzlePeriod[]>();
  for (const period of periods) {
    const list = byNozzle.get(period.nozzleId) ?? [];
    list.push(period);
    byNozzle.set(period.nozzleId, list);
  }

  for (const chain of byNozzle.values()) {
    const ordered = [...chain].sort((a, b) => Date.parse(a.start) - Date.parse(b.start));
    let overlaps = false;

    for (let i = 0; i < ordered.length; i++) {
      for (let j = i + 1; j < ordered.length; j++) {
        const left = ordered[i];
        const right = ordered[j];
        if (!left || !right) continue;
        if (rangesOverlap(left.start, left.end, right.start, right.end)) {
          overlaps = true;
        }
      }
    }

    if (overlaps) {
      flags.push("overlapping_assignment");
      complete = false;
      continue;
    }

    for (let i = 0; i < ordered.length; i++) {
      const period = ordered[i];
      if (!period) continue;
      if (period.closingReading == null) {
        flags.push("missing_handover_reading");
        complete = false;
        continue;
      }

      const segmentLitres = litresDispensed(period.openingReading, period.closingReading);
      litres.set(
        period.attendantId,
        (litres.get(period.attendantId) ?? new Decimal(0)).plus(segmentLitres)
      );
      sales.set(
        period.attendantId,
        (sales.get(period.attendantId) ?? new Decimal(0)).plus(
          segmentLitres.times(period.sellingPrice)
        )
      );

      const next = ordered[i + 1];
      if (!next) continue;

      if (period.end && Date.parse(next.start) > Date.parse(period.end)) {
        flags.push("handover_gap");
        complete = false;
      }

      if (next.openingReading !== period.closingReading) {
        flags.push("handover_meter_mismatch");
        complete = false;
        const gap = new Decimal(next.openingReading).minus(period.closingReading);
        if (gap.gt(0)) unassigned = unassigned.plus(gap);
      }
    }
  }

  let totalLitres = new Decimal(0);
  let totalSales = new Decimal(0);
  const litresByAttendant: Record<string, string> = {};
  const salesByAttendant: Record<string, string> = {};
  for (const [attendant, value] of litres) {
    litresByAttendant[attendant] = value.toFixed(3);
    totalLitres = totalLitres.plus(value);
  }
  for (const [attendant, value] of sales) {
    salesByAttendant[attendant] = value.toFixed(2);
    totalSales = totalSales.plus(value);
  }

  return {
    litresByAttendant,
    salesByAttendant,
    totalLitres: totalLitres.toFixed(3),
    totalSales: totalSales.toFixed(2),
    unassignedLitres: unassigned.toFixed(3),
    flags,
    complete,
  };
}
