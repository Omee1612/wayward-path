import { connection } from "next/server";
import { listFactchecks } from "@/lib/db";

/** GET /api/factchecks — latest Bangladesh fact-checks (Rumor Scanner, Dismislab) for the "recently debunked" list. */
export async function GET() {
  await connection();
  const items = (await listFactchecks(8)).map(({ url, outlet, title, published_at }) => ({ url, outlet, title, published_at }));
  return Response.json({ items });
}
