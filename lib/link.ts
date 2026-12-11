import { stripHtml } from "./text.ts";

/** True for hosts a server-side fetch must never reach (this machine, private networks, link-local). */
export function isPrivateHost(host: string): boolean {
  const h = host.toLowerCase().replace(/^\[|\]$/g, "");
  if (h === "localhost" || h.endsWith(".localhost") || h.endsWith(".local") || h.endsWith(".internal")) return true;
  if (h === "::1" || h.startsWith("fc") || h.startsWith("fd") || h.startsWith("fe80")) return true;
  const m = h.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
  if (!m) return false;
  const [a, b] = [Number(m[1]), Number(m[2])];
  return a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127);
}

const meta = (html: string, name: string) =>
  html.match(new RegExp(`<meta[^>]+(?:property|name)=["']${name}["'][^>]*content=["']([^"']+)["']`, "i"))?.[1] ??
  html.match(new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]*(?:property|name)=["']${name}["']`, "i"))?.[1];

/** Pull readable text out of an article page: title, description and the first paragraphs. */
export function extractLinkText(html: string): string {
  const title = meta(html, "og:title") ?? html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "";
  const desc = meta(html, "og:description") ?? meta(html, "description") ?? "";
  const paras = [...html.replace(/<(script|style|noscript)[\s\S]*?<\/\1>/gi, "").matchAll(/<p[^>]*>([\s\S]*?)<\/p>/gi)]
    .map((m) => stripHtml(m[1]).replace(/\s+/g, " "))
    .filter((p) => p.length > 40)
    .slice(0, 6);
  return [title, desc].map((s) => stripHtml(s)).concat(paras).filter(Boolean).join("\n").slice(0, 3000);
}

/**
 * Fetch a public article link so "Is this real?" can check a link on its own.
 * Returns null when the page can't be read (login walls like Facebook, errors, non-HTML).
 * shortcut: checks the hostname, not the resolved IP, so DNS pointing a public name at a private address
 * isn't caught; resolve and pin the IP before deploying somewhere with sensitive internal services.
 */
export async function fetchLinkText(url: string): Promise<string | null> {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  if (!/^https?:$/.test(u.protocol) || isPrivateHost(u.hostname)) return null;
  // These always answer bots with a login page, which would be "checked" as if it were the post.
  if (/(^|\.)(facebook\.com|fb\.com|fb\.watch|instagram\.com|threads\.net)$/i.test(u.hostname)) return null;
  try {
    const res = await fetch(u, {
      headers: { "User-Agent": "Mozilla/5.0 (compatible; WaywardPath/0.1)", Accept: "text/html" },
      redirect: "follow",
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok || isPrivateHost(new URL(res.url).hostname) || !(res.headers.get("content-type") ?? "").includes("html")) return null;
    const html = (await res.text()).slice(0, 1_500_000);
    const text = extractLinkText(html);
    return text.length > 30 ? text : null;
  } catch {
    return null;
  }
}
