"use client";

import { ExternalLink, ImagePlus, MapPin, Newspaper, ShieldCheck, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { timeAgo, useI18n } from "@/lib/i18n";
import type { AuthenticityResult } from "@/lib/types";
import { ScoreGauge, STATUS_COLOR, StatusBadge, toast } from "./ui";

type Result = Omit<AuthenticityResult, "incident_id"> & {
  incident_id: string | null;
  location: { place_text: string } | null;
  mapped: { incident_id: string; merged: boolean } | null;
  ai: boolean;
  error?: string;
};

/** Downscale a screenshot in the browser so uploads stay small. */
async function toBase64(file: File): Promise<{ data: string; media_type: "image/jpeg" }> {
  const img = await createImageBitmap(file);
  const scale = Math.min(1, 1400 / Math.max(img.width, img.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(img.width * scale);
  canvas.height = Math.round(img.height * scale);
  canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
  const url = canvas.toDataURL("image/jpeg", 0.85);
  return { data: url.split(",")[1], media_type: "image/jpeg" };
}

export function CheckForm() {
  const { t, lang } = useI18n();
  const [text, setText] = useState("");
  const [url, setUrl] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState("");
  const [debunked, setDebunked] = useState<{ url: string; outlet: string; title: string; published_at: string }[] | null>(null);
  useEffect(() => {
    fetch("/api/factchecks").then((r) => r.json()).then((x) => setDebunked(x.items ?? [])).catch(() => setDebunked([]));
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setResult(null);
    try {
      const image = file ? await toBase64(file) : undefined;
      const res = await fetch("/api/check", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text, url, image }) });
      const data = (await res.json()) as Result;
      if (!res.ok) throw new Error(data.error ?? "Check failed");
      setResult(data);
      toast(t("checkDone"), "success");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-6 sm:py-10">
      <div className="sign-plate p-5 sm:p-6">
        <p className="sign-label text-peach">{t("isThisReal")}</p>
        <h1 className="sign-head mt-1 text-4xl sm:text-5xl">{t("checkTitle")}</h1>
        <p className="mt-2 text-base opacity-95">{t("checkIntro")}</p>
      </div>

      <form onSubmit={submit} className="panel mt-4 space-y-4 p-4 sm:p-5">
        <label className="block">
          <span className="sign-label mb-1 block text-muted">{t("postText")}</span>
          <textarea value={text} onChange={(e) => setText(e.target.value)} rows={5} className="field" placeholder="মিরপুর ১০ নম্বরে আজ রাত ১১টায় ছিনতাইকারীরা..." />
        </label>
        <label className="block">
          <span className="sign-label mb-1 block text-muted">{t("postLink")}</span>
          <input value={url} onChange={(e) => setUrl(e.target.value)} type="url" className="field" placeholder="https://facebook.com/..." />
        </label>
        <div>
          <span className="sign-label mb-1 block text-muted">{t("screenshot")}</span>
          {file ? (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-stone bg-sage-tint px-3 py-2">
              <span className="truncate text-sm font-semibold">{file.name}</span>
              <button type="button" onClick={() => setFile(null)} className="grid h-11 w-11 place-items-center rounded-lg hover:bg-grey-tint" aria-label={t("remove")}><X className="h-4 w-4" /></button>
            </div>
          ) : (
            <label className="flex min-h-[56px] cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-dashed border-stone bg-sage-tint text-sm font-semibold transition-colors hover:bg-peach-tint">
              <ImagePlus className="h-5 w-5" /> {t("addScreenshot")}
              <input type="file" accept="image/*" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="sr-only" />
            </label>
          )}
        </div>
        <button disabled={busy || (!text.trim() && !file && !url.trim())} className="btn btn-sign w-full min-h-[52px] text-lg">
          {busy ? <><span className="spinner" /> {t("checking")}</> : <><ShieldCheck className="h-5 w-5" /> {t("checkIt")}</>}
        </button>
        {error && <p className="rounded-xl border border-danger bg-danger-tint p-3 text-sm font-semibold text-danger-dark" role="alert">{error}</p>}
      </form>

      {result && (
        <section className="panel mt-4 overflow-hidden" aria-live="polite">
          <div className="flex flex-col items-center gap-3 border-b-2 border-stone bg-sage-tint p-5 sm:flex-row sm:gap-6">
            <ScoreGauge score={result.score} color={STATUS_COLOR[result.status]} />
            <div className="text-center sm:text-left">
              <p className="sign-label text-muted">{t("authenticity")}</p>
              <div className="mt-1"><StatusBadge status={result.status} size="md" /></div>
              <p className="mt-2 text-sm text-muted">{result.ai ? t("aiChecked") : t("aiOff")}</p>
            </div>
          </div>
          <div className="p-5">
            <h2 className="sign-label text-muted">{t("why")}</h2>
            <ul className="mt-2 space-y-1.5">
              {result.reasons.map((r, k) => (
                <li key={k} className="flex gap-2"><span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-olive-dark" />{r[lang]}</li>
              ))}
            </ul>

            {result.matches.length > 0 && (
              <>
                <h2 className="sign-label mt-5 text-muted">{t("matches")}</h2>
                <ul className="mt-2 divide-y divide-line rounded-xl border-[1.5px] border-stone">
                  {result.matches.map((m, k) => (
                    <li key={k}>
                      <a href={m.url} target="_blank" rel="noreferrer" className="flex items-start gap-2 p-2.5 transition-colors hover:bg-sage-tint">
                        {m.kind === "factcheck" ? <X className="mt-0.5 h-4 w-4 shrink-0 text-danger" strokeWidth={3} /> : <Newspaper className="mt-0.5 h-4 w-4 shrink-0 text-olive-dark" />}
                        <span className="flex-1 font-semibold text-olive-dark">{m.title}</span>
                        <ExternalLink className="mt-0.5 h-4 w-4 shrink-0 text-muted" />
                      </a>
                    </li>
                  ))}
                </ul>
              </>
            )}

            {result.mapped && (
              <p className="mt-5 flex flex-wrap items-center gap-2 rounded-xl border border-olive-dark bg-olive-tint p-3 text-sm font-semibold">
                <MapPin className="h-4 w-4 text-olive-dark" />
                {result.mapped.merged ? t("mergedToMap") : t("addedToMap")}{result.location ? ` — ${result.location.place_text}` : ""}.
                <Link href={`/map?incident=${result.mapped.incident_id}`} className="btn btn-sign min-h-[44px] px-3 text-sm">{t("viewOnMap")}</Link>
              </p>
            )}
          </div>
        </section>
      )}

      <section className="mt-8">
        <h2 className="sign-head flex items-center gap-2 text-2xl"><X className="h-5 w-5 text-danger" strokeWidth={3} /> {t("recentlyDebunked")}</h2>
        {debunked === null ? (
          <div className="mt-3 h-24 animate-pulse rounded-xl bg-grey-tint" />
        ) : debunked.length === 0 ? (
          <p className="mt-2 text-sm text-muted">{t("noFactchecks")}</p>
        ) : (
          <ul className="panel-soft mt-3 divide-y divide-line">
            {debunked.map((f) => (
              <li key={f.url}>
                <a href={f.url} target="_blank" rel="noreferrer" className="block p-3 transition-colors hover:bg-sage-tint">
                  <span className="block font-semibold leading-snug">{f.title}</span>
                  <span className="mt-0.5 block text-sm text-muted">{f.outlet} · {timeAgo(f.published_at, lang)}</span>
                </a>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
