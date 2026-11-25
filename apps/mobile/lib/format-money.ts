export function formatKes(amount: number): string {
  if (!Number.isFinite(amount)) return "KSh 0";
  return `KSh ${amount.toLocaleString("en-KE", { maximumFractionDigits: 0 })}`;
}

export function formatLitres(amount: number): string {
  if (!Number.isFinite(amount)) return "0 L";
  return `${amount.toLocaleString("en-KE", { maximumFractionDigits: 1 })} L`;
}

export function nairobiToday(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Nairobi",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export function formatShortDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat("en-KE", {
      timeZone: "Africa/Nairobi",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(iso));
  } catch {
    return iso.slice(0, 16);
  }
}