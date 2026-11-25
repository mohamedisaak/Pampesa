import { ReconciliationError } from "./errors";

export type ShiftStatus =
  | "draft"
  | "open"
  | "submitted"
  | "under_review"
  | "approved"
  | "locked"
  | "reopened"
  | "cancelled";

const ALLOWED: Record<ShiftStatus, ShiftStatus[]> = {
  draft: ["open"],
  open: ["submitted", "cancelled"],
  submitted: ["under_review", "approved"],
  under_review: ["approved"],
  approved: ["locked", "reopened"],
  locked: ["reopened"],
  reopened: ["open", "submitted"],
  cancelled: [],
};

export function assertShiftTransition(from: ShiftStatus, to: ShiftStatus): void {
  if (!ALLOWED[from].includes(to)) {
    throw new ReconciliationError(`Cannot move a shift from ${from} to ${to}`);
  }
}

/** One open shift per attendant at a station. */
export function assertNoConcurrentOpenShift(openShiftCount: number): void {
  if (openShiftCount >= 1) {
    throw new ReconciliationError("Concurrent shift conflict");
  }
}

export function isDuplicateClientMutation(existingIds: string[], clientMutationId: string): boolean {
  return existingIds.includes(clientMutationId);
}

export function assertNewClientMutation(existingIds: string[], clientMutationId: string): void {
  if (isDuplicateClientMutation(existingIds, clientMutationId)) {
    throw new ReconciliationError("Duplicate offline transaction");
  }
}
