/** Allowed nozzle counts per pump machine (Phase 2 enforcement). */
export const ALLOWED_MACHINE_NOZZLE_COUNTS = [1, 2, 4] as const;

export type MachineNozzleCount = (typeof ALLOWED_MACHINE_NOZZLE_COUNTS)[number];

export function isAllowedNozzleCount(count: number): count is MachineNozzleCount {
  return (ALLOWED_MACHINE_NOZZLE_COUNTS as readonly number[]).includes(count);
}