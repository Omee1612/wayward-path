"use client";

import { ArrowRight, Bike, Car, Footprints, Map as MapIcon, Mic, Newspaper, Phone, Search, ShieldCheck, Siren, Wifi, WifiOff } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useMemo, useState } from "react";
import { num, useI18n, type Lang } from "@/lib/i18n";
import type { Incident, Mode } from "@/lib/types";
import { Logo } from "./Logo";
import { MapLegend } from "./MapLegend";
import { PlaceInput, PlacesDatalist } from "./PlaceInput";
import { rankRoutes, type ApiRoute } from "./RoutePanel";
import { StatusBadge, toast } from "./ui";
import { VerifiedCards } from "./VerifiedCards";

const HeroMap = dynamic(() => import("./HeroMap"), { ssr: false, loading: () => <div className="h-full w-full animate-pulse bg-[var(--map-bg)]" /> });

type L = Record<Lang, string>;
const C = {
  live: { bn: "লাইভ · প্রতি ১০ মিনিটে আপডেট", en: "Live · updated every 10 minutes" },
  h1a: { bn: "নিরাপদে পৌঁছান।", en: "Get home safe." },
  h1b: { bn: "সত্য খবর, নিরাপদ পথ।", en: "True news. Safer roads." },
  sub: {
    bn: "AI প্রতিদিনের খবর ও পোস্ট পড়ে, সত্যতা যাচাই করে, অপরাধ ও দুর্ঘটনা মানচিত্রে দেখায় — আর আপনার সময়ের সবচেয়ে নিরাপদ পথ খুঁজে দেয়।",
    en: "AI reads the day's news and posts, checks what's real, maps crimes and road accidents — and finds the safest route for the hour you travel.",
  },
  searchTitle: { bn: "কোথায় যাবেন?", en: "Where are you going?" },
  openFull: { bn: "পুরো মানচিত্রে খুলুন", en: "Open on the full map" },
  avoids: { bn: "টি রিপোর্ট করা ঘটনা এড়িয়ে", en: " reported incidents avoided" },
  clean: { bn: "এই পথে কোনো রিপোর্ট করা ঘটনা নেই", en: "No reported incidents on this route" },
  demo: { bn: "উদাহরণ: ফার্মগেট → গুলিস্তান", en: "Example: Farmgate → Gulistan" },
  statIncidents: { bn: "ম্যাপ করা ঘটনা", en: "incidents mapped" },
  statSources: { bn: "খবর ও পোস্ট পড়া", en: "articles & posts read" },
  statChecks: { bn: "ফ্যাক্ট-চেক", en: "fact-checks matched" },
  statPlaces: { bn: "স্থান বাংলায় চেনে", en: "places known in Bangla" },
  justVerifiedSub: { bn: "সংবাদ ও পোস্ট থেকে সর্বশেষ যাচাই করা ঘটনা", en: "The latest incidents confirmed from news and posts" },
  seeAll: { bn: "সব ঘটনা মানচিত্রে", en: "All incidents on the map" },
  featuresTitle: { bn: "এক অ্যাপে যা যা পাবেন", en: "What Wayward Path does" },
  howTitle: { bn: "কীভাবে কাজ করে", en: "How it works" },
  sosTitle: { bn: "নেটওয়ার্ক না থাকলেও সাহায্য পৌঁছায়", en: "Help gets through — even with no network" },
  sosBody: { bn: "৩ সেকেন্ড চেপে ধরুন, ৫ সেকেন্ডে বাতিলের সুযোগ। যে সংযোগ আছে, অ্যাপ নিজেই সেটি বেছে নেয়।", en: "Hold for 3 seconds, with 5 seconds to cancel. The app uses whatever connection you still have." },
  finalTitle: { bn: "বাসায় ফেরার আগে পথটা দেখে নিন।", en: "Check your route before you head home." },
  finalBody: { bn: "ফ্রি, লগইন ছাড়া, বাংলা ও ইংরেজিতে। ফোনে ইনস্টল করলে অফলাইনেও খোলে।", en: "Free, no login, in Bangla and English. Install it and it opens offline too." },
  footer: { bn: "তথ্য প্রকাশিত সংবাদ ও পোস্ট থেকে প্রায়-রিয়েলটাইমে আসে — এটি পুলিশের তথ্য নয়। জরুরি অবস্থায় ৯৯৯-এ কল করুন।", en: "Data is near-realtime from published news and posts — not police data. In an emergency, call 999." },
  built: { bn: "TechArenaX ভাইব কোডিং চ্যালেঞ্জ সিজন ০১ · থিম ২: কানেক্ট কমিউনিটিজ", en: "TechArenaX Vibe Coding Challenge S01 · Theme 2: Connect Communities" },
} satisfies Record<string, L>;

const FEATURES: { Icon: typeof Newspaper; tone: string; href: string; title: L; body: L }[] = [
  { Icon: Newspaper, tone: "bg-sage-tint text-olive-dark", href: "/map", title: { bn: "AI খবর পড়ে", en: "AI reads the news" }, body: { bn: "প্রতি ১০ মিনিটে প্রথম আলো, ডেইলি স্টার, Google News ও টেলিগ্রাম। একই ঘটনা পাঁচ জায়গায় এলেও একটাই পিন, সব উৎসসহ।", en: "Prothom Alo, Daily Star, Google News and Telegram every 10 minutes. Five outlets, one pin, every source." } },
  { Icon: ShieldCheck, tone: "bg-peach-tint text-ink", href: "/check", title: { bn: "এটা কি সত্যি?", en: "Is this real?" }, body: { bn: "শেয়ার করার আগে পোস্টটি পেস্ট করুন। সংবাদ, অন্য পোস্ট, ফ্যাক্ট-চেক ও ছবি মিলিয়ে AI কারণসহ জানায়।", en: "Paste a post before you share it. AI checks news, other posts, fact-checkers and the image — and explains why." } },
  { Icon: MapIcon, tone: "bg-dusty-tint text-ink", href: "/map", title: { bn: "আপনার সময়ে নিরাপদ পথ", en: "Safe at your hour" }, body: { bn: "রাত ১১টার পথ আর বিকেল ৪টার পথ এক নয়। ২৪ ঘণ্টা ও ৪ সপ্তাহের ঝুঁকি মিলিয়ে স্থিতিশীল নিরাপদ পথ, কণ্ঠে দিকনির্দেশসহ।", en: "The 11 PM route isn't the 4 PM route. Risk across 24 hours and 4 weeks picks the steadily safe one — with spoken directions." } },
  { Icon: Siren, tone: "bg-danger-tint text-danger-dark", href: "/map", title: { bn: "ইন্টারনেট ছাড়াও এসওএস", en: "SOS without internet" }, body: { bn: "টেলিগ্রামে লাইভ লোকেশন, ডেটা না থাকলে এসএমএস, কিছুই না থাকলে শব্দে কাছের ফোনের মাধ্যমে।", en: "Live location on Telegram, SMS without data, and with nothing at all — sound to a nearby phone." } },
];

const STEPS: { title: L; body: L }[] = [
  { title: { bn: "সংগ্রহ", en: "Collect" }, body: { bn: "সংবাদ, টেলিগ্রাম ও আপনার জমা দেওয়া পোস্ট", en: "News, Telegram and posts you submit" } },
  { title: { bn: "AI পড়ে", en: "AI reads" }, body: { bn: "কী, কোথায়, কখন — বাংলা লেখা থেকেই", en: "What, where and when — straight from Bangla text" } },
  { title: { bn: "যাচাই", en: "Verify" }, body: { bn: "একাধিক উৎস, ফ্যাক্ট-চেক ও কমিউনিটির মত মিলিয়ে", en: "Cross-checked with sources, fact-checks and community votes" } },
  { title: { bn: "নিরাপদ পথ", en: "Safer route" }, body: { bn: "যাচাইকৃত ঝুঁকি দিয়ে পথ বাছাই, আপনার সময়ে", en: "Routes scored by verified risk, at your hour" } },
];

// Default demo route drawn on load (Farmgate → Gulistan)
const DEMO_A: [number, number] = [23.75815, 90.38965];
const DEMO_B: [number, number] = [23.7249, 90.4121];
const bdHourNow = () => new Date(Date.now() + 6 * 3600000).getUTCHours();

const MODES: { m: Mode; Icon: typeof Footprints }[] = [
  { m: "walk", Icon: Footprints },
  { m: "motorbike", Icon: Bike },
  { m: "car", Icon: Car },
];

export function Landing() {
  const { t: tr, lang } = useI18n();
  const t = (x: L) => x[lang];
  const router = useRouter();
  const [stats, setStats] = useState<{ incidents: number; sources: number; factchecks: number } | null>(null);
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [a, setA] = useState<[number, number] | null>(null);
  const [b, setB] = useState<[number, number] | null>(null);
  const [mode, setMode] = useState<Mode>("walk");
  const [routes, setRoutes] = useState<ApiRoute[]>([]);
  const [busy, setBusy] = useState(false);
  const [searched, setSearched] = useState(false); // false = still showing the demo route
  const [animate, setAnimate] = useState(true);
  // Bangladesh hour for ranking; set when route data arrives (reading the clock during render breaks prerendering).
  const [hour, setHour] = useState(12);

  // Same Activity-remount guard as the map page (see VigilanceApp).
  const [mapEpoch, setMapEpoch] = useState(0);
  useLayoutEffect(() => () => setMapEpoch((e) => e + 1), []);

  useEffect(() => {
    fetch("/api/status").then((r) => r.json()).then((s) => setStats(s.counts)).catch(() => {});
    fetch("/api/incidents?hours=720")
      .then((r) => r.json())
      .then((d: { incidents: Incident[] }) => setIncidents(d.incidents.filter((i) => i.geo_conf >= 0.5 && i.status !== "debunked").slice(0, 80)))
      .catch(() => {});
    fetch(`/api/route?from=${DEMO_A.join(",")}&to=${DEMO_B.join(",")}&mode=walk`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d) return;
        setHour(bdHourNow());
        setRoutes((cur) => (cur.length ? cur : d.routes));
      })
      .catch(() => {});
  }, []);

  const ranked = useMemo(() => rankRoutes(routes, hour), [routes, hour]);
  const best = ranked[0];
  const avoided = useMemo(() => {
    if (!best) return 0;
    const seen = new Set(best.contributors.map((c) => c.id));
    return new Set(ranked.slice(1).flatMap((r) => r.contributors).filter((c) => !seen.has(c.id)).map((c) => c.id)).size;
  }, [ranked, best]);

  async function search(e: React.FormEvent) {
    e.preventDefault();
    if (!a || !b) return toast(tr("routeHint"), "info");
    setBusy(true);
    try {
      const res = await fetch(`/api/route?from=${a.join(",")}&to=${b.join(",")}&mode=${mode}`);
      const d = await res.json();
      if (!res.ok) throw new Error(d.error ?? "Routing failed");
      setAnimate(false);
      setHour(bdHourNow());
      setRoutes(d.routes);
      setSearched(true);
      toast(tr("routeFound").replace("{n}", num(d.routes.length, lang)), "success");
    } catch (err) {
      toast((err as Error).message, "error");
    } finally {
      setBusy(false);
    }
  }

  const fullMapHref = searched && a && b ? `/map?from=${a.join(",")}&to=${b.join(",")}&mode=${mode}` : "/map";
  const h2 = "text-2xl font-bold text-ink sm:text-3xl";

  return (
    <div className="pb-24 lg:pb-0">
      {/* HERO: text + large route search on the left, map preview on the right (stacked below 1024px) */}
      <section className="wrap grid grid-cols-1 gap-6 py-6 sm:py-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-stretch lg:gap-10 lg:py-12 xl:gap-12">
        <div className="flex min-w-0 flex-col">
          <span className="inline-flex w-fit items-center gap-2 rounded-full bg-peach-tint px-3 py-1.5 text-base font-semibold text-ink">
            <span className="live-dot" /> {t(C.live)}
          </span>
          <h1 className="mt-4 text-[2.4rem] font-bold leading-[1.1] tracking-tight text-ink sm:text-5xl 2xl:text-6xl">
            {t(C.h1a)}
            <span className="block text-olive-dark">{t(C.h1b)}</span>
          </h1>
          <p className="mt-4 max-w-xl text-lg leading-relaxed text-muted">{t(C.sub)}</p>

          <form onSubmit={search} className="panel mt-6 space-y-4 p-5 sm:p-6">
            <PlacesDatalist />
            <h2 className="text-xl font-bold text-ink">{t(C.searchTitle)}</h2>
            <PlaceInput label={tr("from")} value={a} onChange={setA} />
            <PlaceInput label={tr("to")} value={b} onChange={setB} />
            <fieldset>
              <legend className="sign-label mb-2 text-muted">{tr("travelMode")}</legend>
              <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label={tr("travelMode")}>
                {MODES.map(({ m, Icon }) => (
                  <button key={m} type="button" role="radio" aria-checked={mode === m} onClick={() => setMode(m)} className="chip min-w-0 flex-col justify-center gap-1 px-2 py-2 sm:flex-row sm:gap-2">
                    <Icon className="h-4 w-4 shrink-0" aria-hidden /> <span className="text-center leading-tight">{tr(m)}</span>
                  </button>
                ))}
              </div>
            </fieldset>
            <button type="submit" disabled={busy} className="btn btn-sign w-full min-h-[52px] text-lg">
              {busy ? <><span className="spinner" /> {tr("searching")}</> : <><Search className="h-5 w-5" aria-hidden /> {tr("findRoute")}</>}
            </button>
          </form>
          <p className="mt-4 flex items-center gap-2 text-base text-muted"><Mic className="h-4 w-4 shrink-0" aria-hidden /> {tr("voiceTeaser")}</p>
        </div>

        <div className="flex min-w-0 flex-col gap-3">
          <div className="panel relative h-[360px] overflow-hidden sm:h-[440px] lg:h-auto lg:min-h-[560px] lg:flex-1 xl:min-h-[640px]">
            <HeroMap key={mapEpoch} incidents={incidents} routes={ranked.map((r, k) => ({ coords: r.coords, best: k === 0 }))} a={searched ? a : DEMO_A} b={searched ? b : DEMO_B} animate={animate} onOpen={(id) => router.push(`/map?incident=${id}`)} />
            {!searched && <span className="pointer-events-none absolute left-3 top-3 z-[500] rounded-full border border-stone bg-card px-3 py-1 text-sm font-semibold text-ink shadow-sm">{t(C.demo)}</span>}
            <MapLegend className="absolute bottom-3 left-3 z-[500] max-w-[calc(100%-5rem)]" />
          </div>
          {best && (
            <div className="panel flex flex-wrap items-center gap-x-4 gap-y-2 p-4">
              <span className="rounded-full bg-olive-dark px-3 py-1 text-base font-semibold text-white">{tr("safest")}</span>
              <span className="text-base font-semibold">{num(Math.round(best.duration / 60), lang)} {tr("minutes")} · {num(Math.round(best.distance / 100) / 10, lang)} {tr("km")}</span>
              <span className="text-base text-muted">{avoided ? `${num(avoided, lang)}${t(C.avoids)}` : t(C.clean)}</span>
              <Link href={fullMapHref} className="btn btn-paper ml-auto">{t(C.openFull)} <ArrowRight className="h-4 w-4" aria-hidden /></Link>
            </div>
          )}
        </div>
      </section>

      {/* STATS */}
      <section className="wrap">
        <dl className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {[
            [stats?.incidents, C.statIncidents],
            [stats?.sources, C.statSources],
            [stats?.factchecks, C.statChecks],
            [190, C.statPlaces],
          ].map(([v, label], i) => (
            <div key={i} className="panel px-4 py-5 text-center">
              <dd className="text-3xl font-bold tabular-nums text-olive-dark sm:text-4xl">{typeof v === "number" ? num(v, lang) : "—"}</dd>
              <dt className="mt-1 text-base text-muted">{t(label as L)}</dt>
            </div>
          ))}
        </dl>
      </section>

      {/* JUST VERIFIED */}
      <section className="wrap pt-12 lg:pt-16">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className={`${h2} flex items-center gap-2.5`}><span className="live-dot" /> {tr("justVerified")}</h2>
            <p className="mt-1 text-base text-muted">{t(C.justVerifiedSub)}</p>
          </div>
          <Link href="/map" className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-2 text-base font-semibold text-olive-dark hover:underline">{t(C.seeAll)} <ArrowRight className="h-4 w-4" aria-hidden /></Link>
        </div>
        <VerifiedCards limit={8} />
      </section>

      {/* FEATURES */}
      <section className="wrap pt-14 lg:pt-20">
        <h2 className={h2}>{t(C.featuresTitle)}</h2>
        <ul className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {FEATURES.map((f, i) => (
            <li key={i}>
              <Link href={f.href} className="panel flex h-full flex-col gap-3 p-6 transition-shadow hover:shadow-md">
                <span className={`grid h-12 w-12 place-items-center rounded-2xl ${f.tone}`}><f.Icon className="h-6 w-6" aria-hidden /></span>
                <span className="text-xl font-bold text-ink">{t(f.title)}</span>
                <span className="text-base leading-relaxed text-muted">{t(f.body)}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {/* HOW IT WORKS */}
      <section className="mt-14 bg-sage-tint py-14 lg:mt-20 lg:py-16">
        <div className="wrap">
          <h2 className={h2}>{t(C.howTitle)}</h2>
          <ol className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {STEPS.map((s, i) => (
              <li key={i} className="panel flex gap-4 p-5">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-olive-dark text-lg font-bold text-white">{num(i + 1, lang)}</span>
                <span>
                  <span className="block text-lg font-bold text-ink">{t(s.title)}</span>
                  <span className="mt-0.5 block text-base text-muted">{t(s.body)}</span>
                </span>
              </li>
            ))}
          </ol>
          <div className="mt-6 flex flex-wrap gap-2">
            {(["verified", "likely", "unverified", "debunked"] as const).map((s) => <StatusBadge key={s} status={s} size="md" />)}
          </div>
        </div>
      </section>

      {/* SOS */}
      <section className="wrap grid grid-cols-1 gap-6 py-14 lg:grid-cols-2 lg:items-center lg:gap-12 lg:py-20">
        <div>
          <h2 className={h2}>{t(C.sosTitle)}</h2>
          <p className="mt-3 text-lg text-muted">{t(C.sosBody)}</p>
        </div>
        <ol className="grid gap-3">
          {[
            { Icon: Wifi, tone: "bg-sage-tint text-olive-dark", title: { bn: "ইন্টারনেট আছে", en: "Internet" }, body: { bn: "টেলিগ্রামে লাইভ লোকেশন, প্রতি ১৫ সেকেন্ডে আপডেট", en: "Live location on Telegram, updated every 15 seconds" } },
            { Icon: Phone, tone: "bg-peach-tint text-ink", title: { bn: "শুধু মোবাইল নেটওয়ার্ক", en: "Signal, no data" }, body: { bn: "লোকেশনসহ তৈরি এসএমএস, ৯৯৯-এ এক চাপে কল", en: "A ready SMS with your location, one tap to call 999" } },
            { Icon: WifiOff, tone: "bg-danger-tint text-danger-dark", title: { bn: "কিছুই নেই", en: "Nothing at all" }, body: { bn: "শব্দে কাছের ফোনে এসওএস, সাইরেন, QR — নেটওয়ার্ক ফিরলে নিজে থেকে পাঠানো", en: "SOS over sound, siren, QR — and it sends itself when the network returns" } },
          ].map((r, i) => (
            <li key={i} className="panel flex items-center gap-4 p-4">
              <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-2xl ${r.tone}`}><r.Icon className="h-6 w-6" aria-hidden /></span>
              <span>
                <span className="block text-lg font-semibold text-ink">{t(r.title)}</span>
                <span className="text-base text-muted">{t(r.body)}</span>
              </span>
            </li>
          ))}
        </ol>
      </section>

      {/* CTA */}
      <section className="wrap pb-14 lg:pb-20">
        <div className="sign-plate flex flex-col items-start gap-5 p-6 sm:p-8 lg:flex-row lg:items-center lg:justify-between lg:p-10">
          <div>
            <h2 className="text-2xl font-bold sm:text-3xl">{t(C.finalTitle)}</h2>
            <p className="mt-2 text-lg opacity-95">{t(C.finalBody)}</p>
          </div>
          <Link href="/map" className="btn btn-paper min-h-[52px] shrink-0 px-6 text-lg"><MapIcon className="h-5 w-5" aria-hidden /> {tr("openMap")}</Link>
        </div>
      </section>

      {/* FOOTER */}
      <footer className="border-t border-stone bg-card py-10">
        <div className="wrap">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
            <div className="flex items-center gap-3">
              <Logo size={40} />
              <div>
                <p className="text-lg font-bold text-ink">Wayward Path · সত্যপথ</p>
                <p className="text-base text-muted">{t(C.built)}</p>
              </div>
            </div>
            <nav className="flex flex-wrap gap-x-2 gap-y-1" aria-label="Footer">
              {[["/map", tr("map")], ["/check", tr("isThisReal")], ["/about", tr("about")]].map(([href, label]) => (
                <Link key={href} href={href} className="inline-flex min-h-[44px] items-center rounded-full px-3 text-base font-semibold text-olive-dark hover:bg-sage-tint">{label}</Link>
              ))}
              <a href="tel:999" className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-3 text-base font-semibold text-danger-dark hover:bg-danger-tint"><Phone className="h-4 w-4" aria-hidden /> 999</a>
            </nav>
          </div>
          <p className="mt-6 flex items-start gap-2 text-base text-muted"><ShieldCheck className="h-4 w-4 shrink-0 translate-y-0.5" aria-hidden /> {t(C.footer)}</p>
        </div>
      </footer>
    </div>
  );
}
