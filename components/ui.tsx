"use client";

import { Banknote, CarFront, Check, CircleHelp, Hand, Swords, TriangleAlert, UserX, X, type LucideIcon } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { num, useI18n } from "@/lib/i18n";
import type { IncidentType, Status } from "@/lib/types";

/** Theme colours for places that need a literal value (SVG fills, Leaflet paths). Mirrors :root in globals.css. */
export const COLOR = {
  olive: "#79854f",
  oliveDark: "#55602f",
  dusty: "#83969d",
  peach: "#d5a181",
  stone: "#d4d4d2",
  sage: "#adb096",
  ink: "#2b2f26",
  grey: "#8a8c85",
  danger: "#c0392b",
  paper: "#ffffff",
  // legacy names (map page, until restyled)
  sign: "#55602f",
  signal: "#d5a181",
  line: "#d4d4d2",
} as const;

export const STATUS_COLOR: Record<Status, string> = { verified: COLOR.oliveDark, likely: COLOR.peach, unverified: COLOR.grey, debunked: COLOR.danger };

export const TYPE_ICON: Record<IncidentType, LucideIcon> = {
  snatching: Hand,
  robbery: Banknote,
  assault: Swords,
  harassment: UserX,
  road_accident: CarFront,
};

export function TypeIcon({ type, className = "h-4 w-4" }: { type: IncidentType; className?: string }) {
  const I = TYPE_ICON[type];
  return <I className={className} aria-hidden strokeWidth={2.2} />;
}

const STATUS_UI: Record<Status, { Icon: LucideIcon; cls: string }> = {
  verified: { Icon: Check, cls: "bg-olive-dark text-white border-olive-dark" },
  likely: { Icon: TriangleAlert, cls: "bg-peach text-ink border-peach" },
  unverified: { Icon: CircleHelp, cls: "bg-grey-tint text-ink border-stone" },
  debunked: { Icon: X, cls: "bg-danger text-white border-danger" },
};

/** Verification badge — colour AND icon AND text label, never colour alone. Debunked is struck through. */
export function StatusBadge({ status, score, size = "sm" }: { status: Status; score?: number; size?: "sm" | "md" }) {
  const { t, lang } = useI18n();
  const { Icon, cls } = STATUS_UI[status];
  return (
    <span className={`inline-flex shrink-0 items-center gap-1 rounded-full border font-semibold ${size === "md" ? "px-3 py-1 text-[15px]" : "px-2 py-0.5 text-sm"} ${cls}`}>
      <Icon className={size === "md" ? "h-4 w-4" : "h-3.5 w-3.5"} strokeWidth={2.75} aria-hidden />
      <span className={status === "debunked" ? "line-through decoration-2" : ""}>{t(status)}</span>
      {score !== undefined && <span className="font-semibold opacity-80">· {num(score, lang)}</span>}
    </span>
  );
}

/** 24 tiny bars; the selected hour is highlighted. */
export function Sparkline({ values, hour, color = COLOR.ink }: { values: number[]; hour: number; color?: string }) {
  const max = Math.max(0.0001, ...values);
  return (
    <svg viewBox="0 0 96 24" className="h-6 w-full" aria-hidden>
      {values.map((v, h) => {
        const height = Math.max(1.5, (v / max) * 22);
        return <rect key={h} x={h * 4} y={24 - height} width={3} height={height} fill={h === hour ? COLOR.signal : color} stroke={h === hour ? COLOR.ink : "none"} strokeWidth={0.6} opacity={h === hour ? 1 : 0.55} />;
      })}
    </svg>
  );
}

export function ScoreGauge({ score, color }: { score: number; color: string }) {
  const { lang } = useI18n();
  const angle = (score / 100) * 180;
  const rad = ((180 - angle) * Math.PI) / 180;
  const x = 60 + 48 * Math.cos(rad);
  const y = 60 - 48 * Math.sin(rad);
  return (
    <svg viewBox="0 0 120 70" className="w-40" role="img" aria-label={`${score} / 100`}>
      <path d="M12 60 A48 48 0 0 1 108 60" fill="none" stroke="var(--grey-tint)" strokeWidth="12" />
      <path d={`M12 60 A48 48 0 0 1 ${x.toFixed(1)} ${y.toFixed(1)}`} fill="none" stroke={color} strokeWidth="12" />
      <text x="60" y="58" textAnchor="middle" fill="var(--ink)" fontSize="24" fontWeight="800">
        {num(score, lang)}
      </text>
    </svg>
  );
}

/** Friendly empty state with an optional action. */
export function EmptyState({ icon, title, body, action }: { icon: ReactNode; title: string; body?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 px-4 py-8 text-center">
      <span className="grid h-12 w-12 place-items-center rounded-full bg-sage-tint text-olive-dark">{icon}</span>
      <p className="font-bold text-ink">{title}</p>
      {body && <p className="max-w-xs text-sm text-muted">{body}</p>}
      {action}
    </div>
  );
}

// ---------- toasts ----------

type ToastKind = "success" | "error" | "info";
interface ToastMsg { id: number; text: string; kind: ToastKind }

/** Show a short message from anywhere: toast("Route found", "success"). */
export function toast(text: string, kind: ToastKind = "info") {
  window.dispatchEvent(new CustomEvent("vigilance:toast", { detail: { text, kind } }));
}

export function Toaster() {
  const [items, setItems] = useState<ToastMsg[]>([]);
  useEffect(() => {
    const on = (e: Event) => {
      const { text, kind } = (e as CustomEvent<{ text: string; kind: ToastKind }>).detail;
      const id = Date.now() + Math.random();
      setItems((xs) => [...xs.slice(-2), { id, text, kind }]);
      setTimeout(() => setItems((xs) => xs.filter((x) => x.id !== id)), 4500);
    };
    window.addEventListener("vigilance:toast", on);
    return () => window.removeEventListener("vigilance:toast", on);
  }, []);
  return (
    <div className="pointer-events-none fixed inset-x-0 top-16 z-[1600] flex flex-col items-center gap-2 px-4" role="status" aria-live="polite">
      {items.map((m) => (
        <div
          key={m.id}
          className={`toast-in pointer-events-auto flex max-w-md items-center gap-2 rounded-xl px-4 py-3 text-base font-semibold shadow-lg ${m.kind === "success" ? "bg-olive-dark text-white" : m.kind === "error" ? "bg-danger text-white" : "border border-stone bg-card text-ink"}`}
        >
          {m.kind === "success" ? <Check className="h-4 w-4" strokeWidth={3} /> : m.kind === "error" ? <TriangleAlert className="h-4 w-4" /> : null}
          {m.text}
        </div>
      ))}
    </div>
  );
}
