import postgres from "postgres";

declare global {
  var __bronzeUpSql: ReturnType<typeof postgres> | undefined;
}

export function getDatabaseUrl() {
  return process.env.SUPABASE_DB_URL?.trim() || process.env.DATABASE_URL?.trim() || null;
}

export function getDatabaseClient() {
  const databaseUrl = getDatabaseUrl();

  if (!databaseUrl) {
    return null;
  }

  if (!globalThis.__bronzeUpSql) {
    globalThis.__bronzeUpSql = postgres(databaseUrl, {
      prepare: false,
      max: 1,
      idle_timeout: 20,
      connect_timeout: 10,
    });
  }

  return globalThis.__bronzeUpSql;
}