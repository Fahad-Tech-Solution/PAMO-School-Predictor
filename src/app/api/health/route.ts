import { connection, NextResponse } from "next/server";

import { checkDatabaseConnection } from "@/db/check-connection";

const QUIPS = [
  "Alive and kicking.",
  "Running smoother than a fresh git history.",
  "No bugs detected. (Suspicious, honestly.)",
  "Healthy as a well-indexed database.",
  "Servers are happy. Pager is quiet.",
] as const;

export async function GET() {
  // Opt into dynamic rendering under Next.js cacheComponents.
  await connection();

  // Light DB touch so a daily Vercel Cron keeps Supabase from pausing.
  const db = await checkDatabaseConnection({ includeErrorDetails: false });

  return NextResponse.json(
    {
      status: db.ok ? "ok" : "degraded",
      message: QUIPS[Math.floor(Math.random() * QUIPS.length)],
      uptime_seconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
      made_by: "fahadtechsolution.com",
      database: db.ok ? "ok" : "unavailable",
    },
    {
      status: db.ok ? 200 : 503,
      headers: {
        "Cache-Control": "no-store",
      },
    },
  );
}
