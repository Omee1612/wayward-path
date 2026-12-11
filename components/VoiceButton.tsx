"use client";

import { Mic, MicOff, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useI18n } from "@/lib/i18n";
import { TYPE_LABEL } from "@/lib/types";
import { getRecognition, parseCommand, speak, type VoiceAction } from "@/lib/voice";

type Bubble = { heard: string; reply: string; kind: "ok" | "warn" | "info" } | null;

/**
 * Floating mic: "route to Uttara" / "উত্তরা যাব", "show accidents" / "দুর্ঘটনা দেখাও",
 * "is this area safe" / "এই এলাকা কি নিরাপদ", "SOS" / "বাঁচাও" (opens the SOS countdown — never sends directly).
 */
export function VoiceButton() {
  const { t, lang } = useI18n();
  const router = useRouter();
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState("");
  const [bubble, setBubble] = useState<Bubble>(null);
  const rec = useRef<ReturnType<typeof getRecognition>>(null);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const show = (b: Bubble, ms = 6000) => {
    setBubble(b);
    if (hideTimer.current) clearTimeout(hideTimer.current);
    if (b) hideTimer.current = setTimeout(() => setBubble(null), ms);
  };

  useEffect(() => () => rec.current?.abort(), []);

  function act(heard: string) {
    const cmd = parseCommand(heard);
    const stamp = Date.now();
    switch (cmd.kind) {
      case "sos":
        window.dispatchEvent(new Event("vigilance:sos"));
        show({ heard, reply: t("vSos"), kind: "warn" });
        break;
      case "area":
        router.push(`/map?area=here&voice=1&t=${stamp}`);
        show({ heard, reply: t("vArea"), kind: "ok" });
        speak({ bn: "এই এলাকার নিরাপত্তা দেখছি", en: "Checking this area" }, lang);
        break;
      case "filter": {
        router.push(`/map?type=${cmd.type}&t=${stamp}`);
        const label = cmd.type === "all" ? t("allTypes") : TYPE_LABEL[cmd.type][lang];
        show({ heard, reply: `${t("vShowing")}: ${label}`, kind: "ok" });
        break;
      }
      case "route":
        if (!cmd.place) {
          show({ heard, reply: t("vNoPlace"), kind: "warn" });
          break;
        }
        router.push(`/map?to=${cmd.place.lat},${cmd.place.lng}&voice=1&t=${stamp}`);
        show({ heard, reply: `${t("vRoute")} ${cmd.place.aliases.find((a) => lang === "bn" && /[ঀ-৿]/.test(a)) ?? cmd.place.name}`, kind: "ok" });
        speak({ bn: `${cmd.place.aliases.find((a) => /[ঀ-৿]/.test(a)) ?? cmd.place.name} যাওয়ার নিরাপদ পথ খুঁজছি`, en: `Finding a safe route to ${cmd.place.name}` }, lang);
        break;
      case "safest":
      case "fastest":
      case "start":
      case "stop": {
        // The map page answers if it has a route on screen; otherwise explain how to get one.
        const detail: VoiceAction = { cmd: cmd.kind, handled: false, reply: "" };
        window.dispatchEvent(new CustomEvent("vigilance:voice", { detail }));
        show(detail.handled ? { heard, reply: detail.reply, kind: "ok" } : { heard, reply: t("vNeedRoute"), kind: "info" }, detail.handled ? 6000 : 9000);
        break;
      }
      default:
        show({ heard, reply: t("vUnknown"), kind: "info" }, 9000);
    }
  }

  function toggle() {
    if (listening) {
      rec.current?.abort();
      setListening(false);
      return;
    }
    const r = getRecognition();
    if (!r) {
      show({ heard: "", reply: t("voiceUnsupported"), kind: "warn" }, 8000);
      return;
    }
    rec.current = r;
    r.lang = lang === "bn" ? "bn-BD" : "en-US";
    r.interimResults = true;
    r.maxAlternatives = 1;
    let finalText = "";
    r.onresult = (e) => {
      let text = "";
      for (let i = 0; i < e.results.length; i++) {
        text += e.results[i][0].transcript;
        if (e.results[i].isFinal) finalText = text;
      }
      setInterim(text);
    };
    r.onerror = (e) => {
      setListening(false);
      setInterim("");
      show({ heard: "", reply: e.error === "not-allowed" || e.error === "service-not-allowed" ? t("micDenied") : e.error === "no-speech" ? t("vNoSpeech") : t("voiceUnsupported"), kind: "warn" });
    };
    r.onend = () => {
      setListening(false);
      setInterim("");
      if (finalText.trim()) act(finalText.trim());
    };
    setBubble(null);
    setListening(true);
    r.start();
  }

  return (
    <div className="fixed bottom-[5.75rem] right-4 z-[1100] flex flex-col items-end gap-2">
      {(listening || bubble) && (
        <div className="w-[min(20rem,calc(100vw-2rem))] rounded-2xl border border-stone bg-card p-4 shadow-lg" role="status" aria-live="polite">
          {listening ? (
            <>
              <p className="sign-label text-olive-dark">{t("listening")}</p>
              <p className="mt-1 min-h-[1.5rem] font-semibold">{interim || <span className="text-muted">{t("vExamples")}</span>}</p>
            </>
          ) : bubble ? (
            <>
              <div className="flex items-start justify-between gap-2">
                {bubble.heard ? <p className="text-sm"><span className="font-bold text-muted">{t("heard")}:</span> “{bubble.heard}”</p> : <span />}
                <button onClick={() => setBubble(null)} className="-m-2 grid h-11 w-11 shrink-0 place-items-center rounded-lg hover:bg-sage-tint" aria-label={t("close")}><X className="h-4 w-4" /></button>
              </div>
              <p className={`mt-1 rounded-lg px-2 py-1.5 text-sm font-semibold ${bubble.kind === "ok" ? "bg-olive-tint" : bubble.kind === "warn" ? "bg-peach-tint" : "bg-sage-tint"}`}>{bubble.reply}</p>
            </>
          ) : null}
        </div>
      )}
      <button
        onClick={toggle}
        aria-pressed={listening}
        aria-label={listening ? t("stopListening") : t("voiceCommand")}
        className={`grid h-14 w-14 place-items-center rounded-full shadow-lg transition-transform active:scale-95 ${listening ? "mic-live bg-peach text-ink" : "bg-olive-dark text-white hover:bg-olive-darker"}`}
      >
        {listening ? <MicOff className="h-6 w-6" /> : <Mic className="h-6 w-6" />}
      </button>
    </div>
  );
}
