"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useI18n } from "@/lib/i18n";
import { Logo } from "./Logo";

export function Header() {
  const { t, lang, setLang } = useI18n();
  const path = usePathname();
  const [ai, setAi] = useState<boolean | null>(null);
  useEffect(() => {
    fetch("/api/status")
      .then((r) => r.json())
      .then((s) => setAi(!!s.ai))
      .catch(() => {});
  }, []);
  const link = (href: string, label: string, display = "inline-flex") => {
    const active = path === href;
    return (
      <Link
        href={href}
        aria-current={active ? "page" : undefined}
        className={`${display} min-h-[44px] items-center whitespace-nowrap rounded-full px-3 text-[15px] font-semibold transition-colors lg:px-4 lg:text-base ${active ? "bg-sage text-ink" : "text-olive-dark hover:bg-sage-tint"}`}
      >
        {label}
      </Link>
    );
  };
  return (
    <header className="relative z-[1050] h-16 shrink-0 border-b border-stone bg-card">
      <div className="wrap flex h-full items-center justify-between gap-3">
        <Link href="/" className="flex min-h-[44px] items-center gap-2.5 rounded-xl pr-2" aria-label={t("appName")}>
          <Logo size={36} />
          <span className="leading-tight">
            <span className="hidden text-lg font-bold text-ink min-[400px]:block">{t("appName")}</span>
            <span className="hidden text-sm text-muted xl:block">{t("tagline")}</span>
          </span>
        </Link>
        <nav className="flex items-center gap-1 lg:gap-2" aria-label="Main">
          {link("/map", t("map"))}
          {link("/check", t("isThisReal"))}
          {link("/about", t("about"), "hidden sm:inline-flex")}
          {ai !== null && (
            <span title={ai ? "AI on" : t("aiOff")} className="ml-1 hidden items-center gap-1.5 rounded-full border border-stone px-3 py-1 text-sm font-semibold text-muted md:inline-flex">
              <span className={`h-2 w-2 rounded-full ${ai ? "bg-olive" : "bg-stone"}`} /> AI {ai ? "on" : "off"}
            </span>
          )}
          <button onClick={() => setLang(lang === "bn" ? "en" : "bn")} className="btn btn-paper ml-1 min-w-[56px] px-3 text-[15px]" aria-label="Switch language">
            {lang === "bn" ? "EN" : "বাংলা"}
          </button>
        </nav>
      </div>
    </header>
  );
}
