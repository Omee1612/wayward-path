"use client";

import { useI18n } from "@/lib/i18n";

/** Small map key. Every swatch has a text label, so meaning never depends on colour alone. */
export function MapLegend({ route = true, className = "" }: { route?: boolean; className?: string }) {
  const { lang } = useI18n();
  const L = (bn: string, en: string) => (lang === "bn" ? bn : en);
  return (
    <div className={`rounded-xl border border-stone bg-card/95 px-3 py-2 text-sm text-ink shadow-sm ${className}`} role="note" aria-label={L("মানচিত্রের চিহ্ন", "Map key")}>
      <ul className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <li className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-full border-2 border-white bg-danger shadow-[0_0_0_1px_var(--danger)]" aria-hidden /> {L("যাচাইকৃত ঘটনা", "Verified incident")}</li>
        <li className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-full border-2 border-white bg-danger/60 shadow-[0_0_0_1px_var(--danger)]" aria-hidden /> {L("সম্ভাব্য", "Likely")}</li>
        <li className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-full border-2 border-white bg-grey shadow-[0_0_0_1px_var(--grey)]" aria-hidden /> {L("অযাচাইকৃত", "Unverified")}</li>
        {route && (
          <li className="flex items-center gap-1.5">
            <span className="relative h-2.5 w-6 rounded-full bg-dusty" aria-hidden><span className="absolute inset-x-0.5 inset-y-[3px] rounded-full bg-olive-dark" /></span>
            {L("নিরাপদ পথ", "Safest route")}
          </li>
        )}
      </ul>
    </div>
  );
}
