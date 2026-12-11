"use client";

import { useEffect, useState } from "react";
import { num, useI18n } from "@/lib/i18n";
import { StatusBadge } from "./ui";

interface Status {
  ai: string | null;
  database: string;
  routing: string;
  realtime: boolean;
  counts: { incidents: number; sources: number; factchecks: number };
}

const C = {
  title: { bn: "সত্যপথ কীভাবে কাজ করে", en: "How Wayward Path works" },
  intro: {
    bn: "সত্যপথ প্রতি ১০ মিনিটে বাংলাদেশের সংবাদ ও সোশ্যাল মিডিয়া পড়ে, অপরাধ ও সড়ক দুর্ঘটনার খবর মানচিত্রে বসায়, প্রতিটি পোস্টের সত্যতা যাচাই করে, এবং আপনি যে সময়ে যাবেন সেই সময়ের জন্য নিরাপদ পথ খোঁজে। বিপদে পড়লে এক বোতামে এসওএস — ইন্টারনেট না থাকলেও।",
    en: "Wayward Path reads Bangladesh's news and social media every 10 minutes, maps crimes and road accidents, checks whether each post is real, and finds a route that stays safe at the hour you travel. If something happens, one button sends an SOS — even without internet.",
  },
  sourcesH: { bn: "তথ্যের উৎস", en: "Where the data comes from" },
  sources: {
    bn: ["Google News (বাংলা ও ইংরেজি কীওয়ার্ড), প্রথম আলো, ঢাকা ট্রিবিউন, দ্য বিজনেস স্ট্যান্ডার্ড, দ্য ডেইলি স্টার", "পাবলিক টেলিগ্রাম চ্যানেল; ইউটিউব (API কী দেওয়া থাকলে)", "ব্যবহারকারীর জমা দেওয়া পোস্ট (ফেসবুক লিংক, লেখা বা স্ক্রিনশট)", "ফ্যাক্ট-চেক: Rumor Scanner ও Dismislab"],
    en: ["Google News (Bangla & English keywords), Prothom Alo, Dhaka Tribune, The Business Standard, The Daily Star", "Public Telegram channels; YouTube (when an API key is set)", "Posts submitted by users (Facebook link, text or screenshot)", "Fact-checks: Rumor Scanner and Dismislab"],
  },
  verifyH: { bn: "সত্যতা যাচাই", en: "How verification works" },
  verify: {
    verified: { bn: "অন্তত একটি প্রতিষ্ঠিত সংবাদমাধ্যম বা ৩+ স্বতন্ত্র উৎস", en: "At least one established news outlet, or 3+ independent sources" },
    likely: { bn: "২টি স্বতন্ত্র পোস্ট, বা নির্দিষ্ট ও সামঞ্জস্যপূর্ণ একটি পোস্ট", en: "2 independent posts, or one specific and consistent post" },
    unverified: { bn: "একটিমাত্র পোস্ট — পথ নির্বাচনে মাত্র ২০% গুরুত্ব পায়", en: "A single post — counts only 20% in route planning" },
    debunked: { bn: "ফ্যাক্ট-চেকে ভুয়া, গুজবের লক্ষণ বেশি, বা কমিউনিটি বলছে ভুল — মানচিত্রে লুকানো", en: "Debunked by a fact-checker, strong rumour signals, or the community says false — hidden from the map" },
  },
  verifyNote: {
    bn: "AI দেখে: সংবাদে নিশ্চিত কি না, অন্য অ্যাকাউন্ট থেকে একই কথা আসছে কি না (কপি-পেস্ট একবারই গোনা হয়), আগেই ভুয়া প্রমাণিত দাবির সঙ্গে মেলে কি না, স্থান-সময়ের নির্দিষ্টতা, গুজবের ভাষা, এবং ছবি দাবির সঙ্গে মেলে কি না। স্কোর একটি অনুমান, প্রমাণ নয় — তাই প্রতিটির কারণ ও উৎস দেখানো হয়।",
    en: "The AI checks: news corroboration, whether different accounts report the same thing (copy-pastes count once), matches with already-debunked claims, how specific the place and time are, rumour language, and whether an attached image fits the claim. Scores are estimates, not proof — so every rating shows its reasons and sources.",
  },
  routeH: { bn: "নিরাপদ পথ", en: "Safe routes" },
  formulaH: { bn: "সূত্র", en: "The formula" },
  formula: {
    bn: "ঝুঁকি = Σ তীব্রতা × যাতায়াত-ধরন ওজন × অবস্থান-নিশ্চয়তা × যাচাই-ওজন × সাম্প্রতিকতা × সময়-মিল  ·  চূড়ান্ত = ঝুঁকি(এই ঘণ্টা) + ০.৫ × অস্থিরতা + ০.০৮ × অতিরিক্ত মিনিট  ·  স্কোর = ১০০ ÷ (১ + চূড়ান্ত ÷ ৪)",
    en: "risk = Σ severity × travel-mode weight × location confidence × trust × recency × time match  ·  final = risk(this hour) + 0.5 × instability + 0.08 × extra minutes  ·  score = 100 ÷ (1 + final ÷ 4)",
  },
  route: {
    bn: "প্রতিটি বিকল্প পথের ১৫০ মিটারের মধ্যে ঘটনাগুলো গোনা হয় — তীব্রতা, কত আগে ঘটেছে, দিনের একই সময়ে কি না, অবস্থান কতটা নিশ্চিত, এবং যাচাই অবস্থা অনুযায়ী। শুধু এখন নয়, দিনের ২৪ ঘণ্টা ও গত ৪ সপ্তাহে যে পথ স্থিতিশীলভাবে নিরাপদ, সেটিকে অগ্রাধিকার দেওয়া হয়। জেলা-পর্যায়ের আনুমানিক অবস্থান পথ নির্বাচনে ধরা হয় না। প্রতিটি পথের পাশে দ্রুততম পথটিও দেখানো হয় — কত মিনিট বেশি লাগবে আর কতগুলো ঘটনা কম, আসল সংখ্যায়।",
    en: "Incidents within 150 m of each alternative are weighed by severity, recency, whether they happened at the same time of day, location confidence and verification status. Routes that stay safe across all 24 hours and the last 4 weeks are preferred over ones that are only safe right now. District-level location guesses never affect routes. The fastest route is always shown alongside, with the real difference in minutes and reported incidents.",
  },
  sosH: { bn: "এসওএস ও গোপনীয়তা", en: "SOS and privacy" },
  sos: {
    bn: ["ইন্টারনেট থাকলে: টেলিগ্রামে বিশ্বস্ত যোগাযোগদের লাইভ লোকেশন লিংক", "শুধু মোবাইল নেটওয়ার্ক থাকলে: লোকেশনসহ তৈরি এসএমএস (আপনি Send চাপবেন)", "কিছুই না থাকলে: সাইরেন, কাছের মানুষের জন্য QR, শব্দ-সংকেত রিলে, এবং নেটওয়ার্ক ফিরলে স্বয়ংক্রিয়ভাবে পাঠানো", "ফোন নম্বর শুধু আপনার ফোনে থাকে; লোকেশন কেবল এসওএস বা নিরাপদ-হাঁটা টাইমার চলাকালে শেয়ার হয়"],
    en: ["With internet: a live-location link to trusted contacts on Telegram", "With mobile signal only: a ready SMS with your location (you press Send)", "With nothing: siren, a QR code for a bystander, a sound-signal relay, and automatic sending when the network returns", "Phone numbers stay on your phone; location is shared only during an SOS or an active safe-walk timer"],
  },
  limitsH: { bn: "সীমাবদ্ধতা", en: "Limitations" },
  limits: {
    bn: ["তথ্য প্রকাশিত সংবাদ ও পোস্ট থেকে প্রায়-রিয়েলটাইমে আসে — এটি পুলিশের তথ্য নয়।", "অবস্থান লেখা থেকে অনুমান করা; অনেক খবরে সময় উল্লেখ থাকে না।", "ব্রাউজার নীরবে এসএমএস পাঠাতে পারে না; শব্দ-রিলে কয়েক মিটার পর্যন্ত কাজ করে; ব্লুটুথ মেশ ভবিষ্যতের নেটিভ অ্যাপে।", "জরুরি অবস্থায় সবসময় ৯৯৯-এ কল করুন।"],
    en: ["Data is near-realtime from published news and posts — not police data.", "Locations are estimated from text; many reports don't say what time something happened.", "Browsers can't send SMS silently; the sound relay reaches a few metres; Bluetooth mesh is planned for a native app.", "In an emergency, always call 999."],
  },
  plannedH: { bn: "পরিকল্পিত (এখনো তৈরি হয়নি)", en: "Planned (not built yet)" },
  planned: {
    bn: ["নেটিভ অ্যাপে ব্লুটুথ মেশ — নেটওয়ার্ক ছাড়াই ফোন থেকে ফোনে এসওএস", "পুলিশ বা সরকারি তথ্যের সঙ্গে সংযোগ", "সরাসরি ফেসবুক সংগ্রহ (এখন শুধু ব্যবহারকারীর জমা দেওয়া পোস্ট)", "ঢাকার বাইরে রাস্তা-পর্যায়ের নির্ভুল অবস্থান"],
    en: ["Bluetooth mesh in a native app — phone-to-phone SOS with no network", "Links to police or official data", "Direct Facebook collection (today: user-submitted posts only)", "Street-level locations outside Dhaka"],
  },
  statusH: { bn: "এই মুহূর্তে", en: "Right now" },
  built: { bn: "TechArenaX ভাইব কোডিং চ্যালেঞ্জ সিজন ০১ · থিম ২: কানেক্ট কমিউনিটিজ। Claude Code দিয়ে তৈরি; অ্যাপের ভেতরে Gemini বা Claude API।", en: "TechArenaX Vibe Coding Challenge S01 · Theme 2: Connect Communities. Built with Claude Code; uses the Gemini or Claude API inside the app." },
};

export function AboutContent() {
  const { lang } = useI18n();
  const [s, setS] = useState<Status | null>(null);
  useEffect(() => {
    fetch("/api/status").then((r) => r.json()).then(setS).catch(() => {});
  }, []);
  const h2 = "sign-head mt-10 text-3xl";
  return (
    <article className="mx-auto w-full max-w-2xl px-4 py-6 sm:py-10">
      <div className="sign-plate p-5 sm:p-6">
        <h1 className="sign-head text-4xl sm:text-5xl">{C.title[lang]}</h1>
        <p className="mt-3 text-base leading-relaxed opacity-95">{C.intro[lang]}</p>
      </div>

      {s && (
        <div className="mt-4 grid grid-cols-3 overflow-hidden rounded-xl border border-stone bg-olive-dark" style={{ gap: 2 }}>
          {[
            [s.counts.incidents, lang === "bn" ? "ঘটনা" : "incidents"],
            [s.counts.sources, lang === "bn" ? "উৎস পড়া হয়েছে" : "sources read"],
            [s.counts.factchecks, lang === "bn" ? "ফ্যাক্ট-চেক" : "fact-checks"],
          ].map(([n, label]) => (
            <div key={String(label)} className="bg-card p-3 text-center">
              <p className="sign-head text-4xl">{num(Number(n), lang)}</p>
              <p className="text-sm font-semibold text-muted">{label}</p>
            </div>
          ))}
        </div>
      )}
      {s && (
        <p className="mt-2 text-sm text-muted">
          {C.statusH[lang]}: AI {s.ai ?? "off (keyword mode)"} · DB {s.database} · routing {s.routing} · realtime {s.realtime ? "on" : "polling"}
        </p>
      )}

      <h2 className={h2}>{C.sourcesH[lang]}</h2>
      <ul className="panel-soft mt-3 divide-y divide-stone">{C.sources[lang].map((x) => <li key={x} className="px-3 py-2.5">{x}</li>)}</ul>

      <h2 className={h2}>{C.verifyH[lang]}</h2>
      <ul className="panel-soft mt-3 divide-y divide-stone">
        {(["verified", "likely", "unverified", "debunked"] as const).map((k) => (
          <li key={k} className="flex flex-col gap-1.5 px-3 py-2.5 sm:flex-row sm:items-center sm:gap-3">
            <span className="shrink-0 sm:w-36"><StatusBadge status={k} size="md" /></span>
            <span className="text-sm">{C.verify[k][lang]}</span>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-sm leading-relaxed text-muted">{C.verifyNote[lang]}</p>

      <h2 className={h2}>{C.routeH[lang]}</h2>
      <p className="mt-2 leading-relaxed">{C.route[lang]}</p>

      <h3 className="mt-4 text-sm font-semibold text-muted">{C.formulaH[lang]}</h3>
      <p className="mt-1 rounded-xl border border-stone bg-card p-3 font-mono text-sm leading-relaxed">{C.formula[lang]}</p>

      <h2 className={h2}>{C.sosH[lang]}</h2>
      <ul className="panel-soft mt-3 divide-y divide-stone">{C.sos[lang].map((x) => <li key={x} className="px-3 py-2.5 text-sm">{x}</li>)}</ul>

      <h2 className={h2}>{C.limitsH[lang]}</h2>
      <ul className="mt-3 space-y-2 rounded-xl border border-stone bg-peach-tint p-4 text-sm">{C.limits[lang].map((x) => <li key={x} className="flex gap-2"><span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-olive-dark" />{x}</li>)}</ul>

      <h2 className={h2}>{C.plannedH[lang]}</h2>
      <ul className="panel-soft mt-3 divide-y divide-stone">{C.planned[lang].map((x) => <li key={x} className="flex items-start gap-2 px-3 py-2.5 text-sm"><span className="shrink-0 rounded-full border border-stone bg-card px-2 py-0.5 text-sm font-semibold text-muted">{lang === "bn" ? "পরিকল্পিত" : "Planned"}</span>{x}</li>)}</ul>

      <p className="mt-10 border-t border-stone pt-4 text-sm text-muted">{C.built[lang]}</p>
    </article>
  );
}
