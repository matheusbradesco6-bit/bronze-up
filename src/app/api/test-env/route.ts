import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const databaseUrl = process.env.DATABASE_URL;
  const supabaseDbUrl = process.env.SUPABASE_DB_URL;
  
  return NextResponse.json({
    database_url_set: !!databaseUrl,
    database_url_length: databaseUrl ? databaseUrl.length : 0,
    supabase_db_url_set: !!supabaseDbUrl,
    supabase_db_url_length: supabaseDbUrl ? supabaseDbUrl.length : 0,
    node_env: process.env.NODE_ENV,
  });
}
