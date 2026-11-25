import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export function MigrationRequiredNotice({
  detail,
  summary = "Station setup needs Phase 2/3 tables on your Supabase project. They are not available yet (migrations not applied to cloud).",
}: {
  detail?: string;
  summary?: string;
}) {
  return (
    <Card className="border-amber-200 bg-amber-50">
      <CardHeader>
        <CardTitle className="text-base text-amber-900">Database update required</CardTitle>
      </CardHeader>
      <CardContent className="space-y-2 text-sm text-amber-950">
        <p>{summary}</p>
        <p className="font-mono text-xs">From the repo root: supabase db push --remote</p>
        {detail && <p className="text-xs text-amber-800">{detail}</p>}
      </CardContent>
    </Card>
  );
}

function isSchemaMissingError(message: string | undefined) {
  if (!message) return false;
  const lower = message.toLowerCase();
  return (
    lower.includes("schema cache") ||
    lower.includes("does not exist") ||
    lower.includes("could not find the table")
  );
}

export function getSchemaMigrationError(
  results: { error: { message?: string; code?: string } | null }[]
): string | null {
  for (const r of results) {
    if (r.error && (r.error.code === "PGRST205" || isSchemaMissingError(r.error.message))) {
      return r.error.message ?? "Missing database tables";
    }
  }
  return null;
}