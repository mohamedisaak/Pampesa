export function stationNeedsOpeningSetup(
  tankCount: number,
  openingBalancesRecorded: boolean
): boolean {
  if (tankCount === 0) return true;
  if (!openingBalancesRecorded) return true;
  return false;
}