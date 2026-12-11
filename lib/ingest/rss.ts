import { XMLParser } from "fast-xml-parser";
import { insertSource, sourceExists } from "../db.ts";
import { isCandidate, stripHtml } from "../text.ts";

const UA = "Mozilla/5.0 (compatible; vigilance-hackathon/0.1)";

export interface FeedItem {
  title: string;
  link: string;
  description: string;
  pubDate: string;
  outlet: string;
}

const OUTLET_FEEDS: { outlet: string; url: string }[] = [
  { outlet: "Prothom Alo", url: "https://www.prothomalo.com/feed/" },
  { outlet: "Prothom Alo English", url: "https://en.prothomalo.com/feed/" },
  { outlet: "Dhaka Tribune", url: "https://www.dhakatribune.com/feed/" },
  { outlet: "The Business Standard", url: "https://www.tbsnews.net/top-news/rss.xml" },
  { outlet: "The Daily Star", url: "https://www.thedailystar.net/frontpage/rss.xml" },
];

const GOOGLE_QUERIES_BN = [
  "ছিনতাই", "ডাকাতি", "সড়ক দুর্ঘটনা", "ছুরিকাঘাত", "বাসচাপা", "মোটরসাইকেল দুর্ঘটনা", "ইভটিজিং",
  // Dhaka-focused: titles of capital-city stories usually name the area ("মোহাম্মদপুরে…")
  "রাজধানীতে ছিনতাই", "রাজধানীতে সড়ক দুর্ঘটনা", "ছিনতাইকারীর ছুরিকাঘাতে", "মোহাম্মদপুরে ছিনতাই", "মিরপুরে ছিনতাই",
  "যাত্রাবাড়ীতে", "উত্তরায় ছিনতাই", "রাজধানীতে ডাকাতি",
];
const GOOGLE_QUERIES_EN = ["Dhaka snatching", "Dhaka mugging", "Bangladesh road accident killed", "Dhaka robbery", "Dhaka stabbed"];

const googleFeed = (q: string, days: number, lang: "bn" | "en") =>
  `https://news.google.com/rss/search?q=${encodeURIComponent(`${q} when:${days}d`)}&hl=${lang === "bn" ? "bn" : "en-BD"}&gl=BD&ceid=BD:${lang === "bn" ? "bn" : "en"}`;

const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: "@_", textNodeName: "#text" });
const txt = (v: unknown): string => (typeof v === "string" ? v : v && typeof v === "object" && "#text" in v ? String((v as Record<string, unknown>)["#text"]) : v == null ? "" : String(v));

export async function fetchFeed(url: string, outlet: string): Promise<FeedItem[]> {
  const res = await fetch(url, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error(`${outlet}: HTTP ${res.status}`);
  const xml = parser.parse(await res.text());
  const raw = xml?.rss?.channel?.item ?? [];
  const items = Array.isArray(raw) ? raw : [raw];
  return items.map((it: Record<string, unknown>) => {
    let title = stripHtml(txt(it.title));
    let src = outlet;
    if (it.source) {
      // Google News: "<title> - <Outlet>" plus a <source> element
      src = txt(it.source) || outlet;
      title = title.replace(new RegExp(`\\s+-\\s+${src.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`), "");
    }
    return {
      title,
      link: txt(it.link),
      description: stripHtml(txt(it.description)).slice(0, 2000),
      pubDate: txt(it.pubDate),
      outlet: src,
    };
  });
}

/** Pull news feeds and store new candidate articles (keyword pre-filter, no AI). */
export async function ingestNews(opts: { days?: number } = {}): Promise<{ fetched: number; stored: number; errors: string[] }> {
  const days = opts.days ?? 2;
  const feeds = [
    ...OUTLET_FEEDS,
    ...GOOGLE_QUERIES_BN.map((q) => ({ outlet: "Google News", url: googleFeed(q, days, "bn") })),
    ...GOOGLE_QUERIES_EN.map((q) => ({ outlet: "Google News", url: googleFeed(q, days, "en") })),
  ];
  let fetched = 0, stored = 0;
  const errors: string[] = [];
  const seenTitles = new Set<string>();
  const cutoff = Date.now() - days * 86400000;
  for (const f of feeds) {
    try {
      if (f.outlet === "Google News") await new Promise((r) => setTimeout(r, 1200)); // avoid HTTP 429
      const items = await fetchFeed(f.url, f.outlet);
      fetched += items.length;
      for (const it of items) {
        const published = Date.parse(it.pubDate);
        if (!it.link || Number.isNaN(published) || published < cutoff) continue;
        if (!isCandidate(`${it.title} ${it.description}`)) continue;
        const key = it.title.trim().toLowerCase();
        if (seenTitles.has(key) || (await sourceExists(it.link))) continue;
        seenTitles.add(key);
        // Feeds sometimes stamp local time as GMT (dates in the future); cap at now.
        await insertSource({ url: it.link, kind: "news", outlet: it.outlet, title: it.title, text: it.description, published_at: new Date(Math.min(published, Date.now())).toISOString() });
        stored++;
      }
    } catch (e) {
      errors.push((e as Error).message);
    }
  }
  return { fetched, stored, errors };
}
