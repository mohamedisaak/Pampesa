export function parseVehiclePlates(text: string): string[] {
  const seen = new Set<string>();
  const plates: string[] = [];
  for (const part of text.split(/[\n,;]+/)) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const key = trimmed.toUpperCase().replace(/\s+/g, "");
    if (seen.has(key)) continue;
    seen.add(key);
    plates.push(trimmed);
  }
  return plates;
}

export function formatVehiclePlates(vehicles: string[]): string {
  return vehicles.join(", ");
}