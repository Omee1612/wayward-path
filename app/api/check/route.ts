import { fetchLinkText } from "@/lib/link";
import { aiEnabled } from "@/lib/ai";
import { checkPost } from "@/lib/authenticity";
import { getIncident, insertSource, sourceExists } from "@/lib/db";
import { attachToIncident, upsertIncident } from "@/lib/pipeline";

export const maxDuration = 120;

const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"] as const;
type ImageType = (typeof IMAGE_TYPES)[number];

/**
 * POST /api/check { text?, url?, image?: { data: base64, media_type }, report?: boolean } — text, screenshot or a link on its own
 * Scores a post. If it describes an incident and isn't debunked, it's added to the map (report defaults to true).
 */
export async function POST(req: Request) {
  let body: { text?: string; url?: string; image?: { data?: string; media_type?: string }; report?: boolean };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const text = (body.text ?? "").slice(0, 5000);
  const url = (body.url ?? "").trim().slice(0, 500);
  const image =
    body.image?.data && IMAGE_TYPES.includes(body.image.media_type as ImageType) && body.image.data.length < 7_000_000
      ? { data: body.image.data, media_type: body.image.media_type as ImageType }
      : undefined;
  if (url && !/^https?:\/\//i.test(url)) return Response.json({ error: "Link must start with http(s)://" }, { status: 400 });
  let postText = text;
  if (!postText.trim() && !image && url) {
    // A link on its own: read the page (works for news articles; Facebook needs a login, so it returns nothing).
    postText = (await fetchLinkText(url)) ?? "";
    if (!postText) return Response.json({ error: "Couldn't read that link (Facebook and some sites need a login). Paste the post text or add a screenshot." }, { status: 422 });
  }
  if (!postText.trim() && !image) return Response.json({ error: "Paste the post text, add a screenshot, or give a link" }, { status: 400 });

  const result = await checkPost({ text: postText, url: url || undefined, image });

  let mapped: { incident_id: string; merged: boolean } | null = null;
  if (body.report !== false && result.extracted && result.geo && result.status !== "debunked") {
    const sourceUrl = url || `submission:${crypto.randomUUID()}`;
    if (!(await sourceExists(sourceUrl))) {
      const src = await insertSource({
        url: sourceUrl,
        kind: "facebook_submission",
        outlet: url ? new URL(url).hostname.replace(/^www\./, "") : "User submission",
        title: result.post_text.split("\n")[0].slice(0, 200),
        text: result.post_text.slice(0, 3000),
        published_at: new Date().toISOString(),
      });
      const matched = result.incident_id ? await getIncident(result.incident_id) : null;
      if (matched) {
        await attachToIncident(src, matched, result.score);
        mapped = { incident_id: matched.id, merged: true };
      } else {
        const { incident, merged } = await upsertIncident(src, result.extracted, result.geo, result.score);
        mapped = { incident_id: incident.id, merged };
      }
    }
  }

  const { geo, ...rest } = result;
  return Response.json({ ...rest, location: geo, mapped, ai: aiEnabled() });
}
