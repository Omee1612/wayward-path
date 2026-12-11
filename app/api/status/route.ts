import { connection } from "next/server";
import { aiEnabled, MODEL } from "@/lib/ai";
import { counts, usingSupabase } from "@/lib/db";

/** GET /api/status — what's configured, for the About page and debugging. */
export async function GET() {
  await connection(); // data store reads are synchronous in file mode; never prerender this
  return Response.json({
    ai: aiEnabled() ? MODEL : null,
    database: usingSupabase ? "supabase" : "local-file",
    routing: process.env.ORS_API_KEY ? "openrouteservice" : "osrm",
    realtime: !!(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY),
    counts: await counts(),
  });
}
