import { insertSource, sourceExists, upsertFactcheck } from "../db.ts";
import { isCandidate, stripHtml } from "../text.ts";
import { fetchFeed } from "./rss.ts";

const UA = "Mozilla/5.0 (compatible; vigilance-hackathon/0.1)";

/**
 * TELEGRAM_CHANNELS="prothomalo:news,somoytv:news,somechannel"
 * Channels marked ":news" belong to established outlets and count as news; others are social posts.
 */
function channels(): { name: string; trusted: boolean }[] {
  const raw = process.env.TELEGRAM_CHANNELS ?? "prothomalo:news,somoytv:news";
  return raw
    .split(",")
    .map((c) => c.trim())
    .filter(Boolean)
    .map((c) => ({ name: c.split(":")[0], trusted: c.endsWith(":news") }));
}

export interface TelegramPost {
  url: string;
  text: string;
  datetime: string;
}

/** Parse the public preview page https://t.me/s/<channel>. */
export function parseTelegram(html: string, channel: string): TelegramPost[] {
  const posts: TelegramPost[] = [];
  const blocks = html.split('class="tgme_widget_message_wrap').slice(1);
  for (const b of blocks) {
    const id = b.match(/data-post="([^"]+)"/)?.[1];
    const textHtml = b.match(/<div class="tgme_widget_message_text[^"]*"[^>]*>([\s\S]*?)<\/div>/)?.[1];
    const datetime = b.match(/<time[^>]*datetime="([^"]+)"/)?.[1];
    if (!id || !textHtml || !datetime) continue;
    posts.push({ url: `https://t.me/${id}`, text: stripHtml(textHtml), datetime });
  }
  return posts.filter((p) => p.url.toLowerCase().includes(`/${channel.toLowerCase()}/`));
}

export async function ingestTelegram(): Promise<{ stored: number; errors: string[] }> {
  let stored = 0;
  const errors: string[] = [];
  for (const ch of channels()) {
    try {
      const res = await fetch(`https://t.me/s/${ch.name}`, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(15000) });
      if (!res.ok) throw new Error(`telegram ${ch.name}: HTTP ${res.status}`);
      const cutoff = Date.now() - 3 * 86400000;
      for (const p of parseTelegram(await res.text(), ch.name)) {
        if (Date.parse(p.datetime) < cutoff || !isCandidate(p.text) || (await sourceExists(p.url))) continue;
        await insertSource({
          url: p.url,
          kind: ch.trusted ? "news" : "telegram",
          outlet: `Telegram · ${ch.name}`,
          title: p.text.split("\n")[0].slice(0, 200),
          text: p.text.slice(0, 3000),
          published_at: new Date(p.datetime).toISOString(),
        });
        stored++;
      }
    } catch (e) {
      errors.push((e as Error).message);
    }
  }
  return { stored, errors };
}

/** YouTube Data API keyword search (needs YOUTUBE_API_KEY). */
export async function ingestYouTube(): Promise<{ stored: number; errors: string[] }> {
  const key = process.env.YOUTUBE_API_KEY;
  if (!key) return { stored: 0, errors: [] };
  let stored = 0;
  const errors: string[] = [];
  const after = new Date(Date.now() - 2 * 86400000).toISOString();
  for (const q of ["ছিনতাই ঢাকা", "সড়ক দুর্ঘটনা", "ডাকাতি"]) {
    try {
      const url = `https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&maxResults=10&regionCode=BD&order=date&publishedAfter=${after}&q=${encodeURIComponent(q)}&key=${key}`;
      const res = await fetch(url, { signal: AbortSignal.timeout(15000) });
      if (!res.ok) throw new Error(`youtube: HTTP ${res.status}`);
      const data = (await res.json()) as { items?: { id: { videoId: string }; snippet: { title: string; description: string; channelTitle: string; publishedAt: string } }[] };
      for (const v of data.items ?? []) {
        const link = `https://www.youtube.com/watch?v=${v.id.videoId}`;
        const text = `${v.snippet.title}\n${v.snippet.description}`;
        if (!isCandidate(text) || (await sourceExists(link))) continue;
        await insertSource({ url: link, kind: "youtube", outlet: `YouTube · ${v.snippet.channelTitle}`, title: stripHtml(v.snippet.title), text: stripHtml(v.snippet.description), published_at: v.snippet.publishedAt });
        stored++;
      }
    } catch (e) {
      errors.push((e as Error).message);
    }
  }
  return { stored, errors };
}

const FACTCHECK_FEEDS = [
  { outlet: "Rumor Scanner", url: "https://rumorscanner.com/feed" },
  { outlet: "Dismislab", url: "https://dismislab.com/feed/" },
];

export async function ingestFactchecks(): Promise<{ stored: number; errors: string[] }> {
  let stored = 0;
  const errors: string[] = [];
  for (const f of FACTCHECK_FEEDS) {
    try {
      for (const it of await fetchFeed(f.url, f.outlet)) {
        const published = Date.parse(it.pubDate);
        if (!it.link || Number.isNaN(published)) continue;
        if (await upsertFactcheck({ url: it.link, outlet: f.outlet, title: it.title, summary: it.description.slice(0, 600), published_at: new Date(published).toISOString() })) stored++;
      }
    } catch (e) {
      errors.push((e as Error).message);
    }
  }
  return { stored, errors };
}
