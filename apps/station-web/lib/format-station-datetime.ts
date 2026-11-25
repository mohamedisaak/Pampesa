/** Kenya locale + station timezone so SSR and browser render the same string (avoids hydration mismatch). */

export const STATION_TIMEZONE = "Africa/Nairobi";

const stationDateTimeFormatter = new Intl.DateTimeFormat("en-KE", {
  timeZone: STATION_TIMEZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hour12: false,
});

export function formatStationDateTime(iso: string): string {
  return stationDateTimeFormatter.format(new Date(iso));
}