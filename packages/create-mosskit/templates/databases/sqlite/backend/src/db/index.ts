import { createClient } from "@libsql/client";

export async function getDatabaseHealth(connectionString: string) {
  const db = createClient({
    url: connectionString
  });

  try {
    await db.execute("select 1");
    return {
      configured: true,
      connected: true
    };
  } catch {
    return {
      configured: true,
      connected: false
    };
  } finally {
    db.close();
  }
}
