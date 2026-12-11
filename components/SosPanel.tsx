"use client";

import {
  CheckCircle2, ChevronDown, Ear, Hospital, MapPin, MessageSquare, Phone, QrCode, Shield, Siren, Timer, Users, Volume2, VolumeX, WifiOff, X,
} from "lucide-react";
import QRCode from "qrcode";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { chirp, listen, startSiren } from "@/lib/audio";
import {
  batteryLevel, deviceId, enqueue, flushQueue, getContacts, getMyName, getPosition, saveContacts, saveMyName,
  smsLink, sosMessage, type Contact, type Fix,
} from "@/lib/device";
import { haversine } from "@/lib/geo";
import { num, useI18n } from "@/lib/i18n";
import { encodeRelayPayload, parseRelayPayload } from "@/lib/relay";
import { toast } from "./ui";

type Phase = "idle" | "countdown" | "sending" | "active";
interface Result { mode: "online" | "queued"; notified: number; telegram: boolean }

const HOLD_MS = 3000;
const COUNTDOWN = 5;

export function SosPanel() {
  const { t, lang } = useI18n();
  const [open, setOpen] = useState(false);
  const [phase, setPhase] = useState<Phase>("idle");
  const [hold, setHold] = useState(0);
  const [count, setCount] = useState(COUNTDOWN);
  const [silent, setSilent] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [message, setMessage] = useState("");
  const [sosId, setSosId] = useState<string | null>(null);
  const [sirenOn, setSirenOn] = useState(false);
  const [strobe, setStrobe] = useState(false);
  const [qr, setQr] = useState<string | null>(null);
  const [chirping, setChirping] = useState(false);
  const [online, setOnline] = useState(true);
  const stopSiren = useRef<(() => void) | null>(null);
  const holdTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const fixRef = useRef<Fix | null>(null);
  const batteryRef = useRef<number | null>(null);

  // Offline queue: send whatever was stored while offline as soon as the network is back.
  useEffect(() => {
    const update = () => {
      setOnline(navigator.onLine);
      if (navigator.onLine) void flushQueue().then((n) => n && toast(t("queuedSent"), "success"));
    };
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, [t]);

  const beginCountdown = useCallback(() => {
    setOpen(true);
    setCount(COUNTDOWN);
    setPhase((p) => (p === "idle" ? "countdown" : p));
  }, []);

  // Shake (Android) and the voice command "SOS" both open the cancelable countdown — never send directly.
  useEffect(() => {
    let hits: number[] = [];
    const onMotion = (e: DeviceMotionEvent) => {
      const a = e.accelerationIncludingGravity;
      if (!a?.x || !a.y || !a.z) return;
      if (Math.hypot(a.x, a.y, a.z) < 28) return;
      const now = Date.now();
      hits = [...hits.filter((h) => now - h < 1500), now];
      if (hits.length >= 3) {
        hits = [];
        beginCountdown();
      }
    };
    window.addEventListener("devicemotion", onMotion);
    window.addEventListener("vigilance:sos", beginCountdown);
    return () => {
      window.removeEventListener("devicemotion", onMotion);
      window.removeEventListener("vigilance:sos", beginCountdown);
    };
  }, [beginCountdown]);

  const trigger = useCallback(async () => {
    setPhase("sending");
    if (!silent) {
      stopSiren.current = startSiren();
      setSirenOn(true);
      setStrobe(true);
    }
    const [fix, battery] = await Promise.all([getPosition(), batteryLevel()]);
    fixRef.current = fix;
    batteryRef.current = battery;
    const name = getMyName();
    setMessage(sosMessage(name, fix, battery));
    const body = { user_id: deviceId(), name, lat: fix?.lat, lng: fix?.lng, accuracy: fix?.accuracy, battery, silent, created_at: new Date().toISOString() };
    let res: Result = { mode: "queued", notified: 0, telegram: false };
    if (navigator.onLine) {
      try {
        const r = await fetch("/api/sos", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
        if (!r.ok) throw new Error(String(r.status));
        const data = (await r.json()) as { id: string; notified: number; telegram?: boolean };
        setSosId(data.id);
        res = { mode: "online", notified: data.notified, telegram: !!data.telegram };
      } catch {
        enqueue({ kind: "sos", body });
      }
    } else enqueue({ kind: "sos", body });
    setResult(res);
    setPhase("active");
  }, [silent]);

  // Countdown 5…1, then send.
  useEffect(() => {
    if (phase !== "countdown") return;
    const id = setTimeout(() => (count <= 1 ? void trigger() : setCount((c) => c - 1)), 1000);
    return () => clearTimeout(id);
  }, [phase, count, trigger]);

  // Live location every ≥15 s while an online SOS is active.
  useEffect(() => {
    if (phase !== "active" || !sosId || !("geolocation" in navigator)) return;
    let last = 0;
    const watch = navigator.geolocation.watchPosition(
      (p) => {
        if (Date.now() - last < 15000) return;
        last = Date.now();
        void fetch(`/api/sos/${sosId}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ user_id: deviceId(), action: "location", lat: p.coords.latitude, lng: p.coords.longitude }),
        }).catch(() => {});
      },
      () => {},
      { enableHighAccuracy: true, maximumAge: 10000 },
    );
    return () => navigator.geolocation.clearWatch(watch);
  }, [phase, sosId]);

  function startHold() {
    if (phase !== "idle") return;
    const started = Date.now();
    holdTimer.current = setInterval(() => {
      const p = Math.min(1, (Date.now() - started) / HOLD_MS);
      setHold(p);
      if (p >= 1) {
        endHold();
        beginCountdown();
      }
    }, 50);
  }
  function endHold() {
    if (holdTimer.current) clearInterval(holdTimer.current);
    holdTimer.current = null;
    setHold(0);
  }

  function toggleSiren() {
    if (sirenOn) {
      stopSiren.current?.();
      stopSiren.current = null;
      setSirenOn(false);
      setStrobe(false);
    } else {
      stopSiren.current = startSiren();
      setSirenOn(true);
    }
  }

  async function showQr() {
    const phones = getContacts().map((c) => `${c.name}: ${c.phone}`).join(", ");
    setQr(await QRCode.toDataURL(`${message}${phones ? `\nPlease send to / এই নম্বরে পাঠান: ${phones}` : ""}`, { width: 280, margin: 1, color: { dark: "#14211d", light: "#ffffff" } }));
  }

  async function doChirp() {
    setChirping(true);
    try {
      const payload = encodeRelayPayload({ user_id: deviceId(), lat: fixRef.current?.lat ?? null, lng: fixRef.current?.lng ?? null, battery: batteryRef.current });
      for (let i = 0; i < 3; i++) {
        await chirp(payload);
        await new Promise((r) => setTimeout(r, 800));
      }
      toast(t("chirpDone"), "success");
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setChirping(false);
    }
  }

  async function imSafe() {
    stopSiren.current?.();
    stopSiren.current = null;
    setSirenOn(false);
    setStrobe(false);
    if (sosId) await fetch(`/api/sos/${sosId}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ user_id: deviceId(), action: "resolve" }) }).catch(() => {});
    setSosId(null);
    setResult(null);
    setQr(null);
    setPhase("idle");
    toast(t("markedSafe"), "success");
  }

  const contacts = typeof window === "undefined" ? [] : getContacts();

  return (
    <>
      {strobe && (
        <button onClick={() => setStrobe(false)} className="strobe fixed inset-0 z-[2000] flex items-end justify-center pb-24 text-base font-bold text-white" aria-label={t("stopSiren")}>
          <span className="rounded-xl border-2 border-white px-4 py-2">{t("stopSiren")}</span>
        </button>
      )}

      <button
        onClick={() => setOpen(true)}
        className={`fixed bottom-4 right-4 z-[1100] grid h-16 w-16 place-items-center rounded-full border-[3px] border-white bg-danger text-base font-bold text-white shadow-lg transition-transform hover:bg-danger-dark active:scale-95 ${phase === "active" ? "ring-4 ring-peach" : ""}`}
        aria-label={t("sosTitle")}
      >
        {t("sos")}
      </button>

      {open && (
        <div className="fixed inset-0 z-[1200] flex justify-end bg-ink/50" onClick={() => phase === "idle" && setOpen(false)}>
          <section role="dialog" aria-modal="true" aria-label={t("sosTitle")} onClick={(e) => e.stopPropagation()} className="flex h-full w-full max-w-md flex-col overflow-y-auto border-l-2 border-stone bg-concrete">
            <div className="sticky top-0 z-10 flex items-center justify-between border-b-4 border-stone bg-danger px-4 py-3 text-white">
              <h2 className="sign-head flex items-center gap-2 text-2xl"><Siren className="h-6 w-6" /> {t("sosTitle")}</h2>
              <button onClick={() => setOpen(false)} className="grid h-11 w-11 place-items-center rounded-lg hover:bg-danger-dark" aria-label={t("close")}><X className="h-5 w-5" /></button>
            </div>
            <div className="p-4">
              {!online && <p className="mb-3 flex items-center gap-2 rounded-xl border border-stone bg-peach p-2.5 text-sm font-semibold"><WifiOff className="h-4 w-4" /> {t("offlineBanner")}</p>}

              {phase === "idle" && (
                <div className="flex flex-col items-center gap-3 py-4">
                  <button
                    onPointerDown={startHold}
                    onPointerUp={endHold}
                    onPointerLeave={endHold}
                    onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && beginCountdown()}
                    className="relative grid h-48 w-48 select-none place-items-center rounded-full border-4 border-stone bg-danger text-5xl font-extrabold text-white shadow-[0_5px_0_var(--ink)] active:translate-y-[3px]"
                    style={{ touchAction: "none" }}
                  >
                    <svg className="absolute inset-0 -rotate-90" viewBox="0 0 100 100" aria-hidden>
                      <circle cx="50" cy="50" r="45" fill="none" stroke="#fff" strokeWidth="6" strokeDasharray={`${hold * 283} 283`} />
                    </svg>
                    <span className="sign-head">SOS</span>
                  </button>
                  <p className="font-bold">{t("holdForSos")}</p>
                  <label className="flex min-h-[44px] items-center gap-2 text-sm font-semibold">
                    <input type="checkbox" checked={silent} onChange={(e) => setSilent(e.target.checked)} className="h-5 w-5 accent-[var(--danger)]" /> {t("silentMode")}
                  </label>
                  <p className="text-center text-sm text-muted">{t("shakeHint")} {t("voiceSosHint")}</p>
                </div>
              )}

              {phase === "countdown" && (
                <div className="flex flex-col items-center gap-4 py-8" role="alert">
                  <p className="font-bold">{t("sendingIn")}</p>
                  <p className="sign-head text-8xl text-danger">{num(count, lang)}</p>
                  <button onClick={() => setPhase("idle")} className="btn btn-paper w-full min-h-[64px] text-xl">{t("cancel")}</button>
                </div>
              )}

              {phase === "sending" && <p className="py-10 text-center font-semibold"><span className="spinner" /> {t("locating")}</p>}

              {phase === "active" && result && (
                <div className="space-y-3">
                  <p className={`rounded-xl border border-stone p-3 text-sm font-semibold ${result.mode === "online" && result.notified ? "bg-olive-dark text-on-sign" : "bg-peach text-ink"}`} role="status">
                    {result.mode === "queued" ? t("sosQueued") : result.notified ? t("sosSentN").replace("{n}", num(result.notified, lang)) : t("sosSentNoTg")}
                    {sosId && <span className="mt-1 flex items-center gap-1 text-sm opacity-90"><MapPin className="h-3.5 w-3.5" /> {t("liveSharing")}</span>}
                  </p>
                  <a href="tel:999" className="btn btn-danger w-full min-h-[56px] text-lg"><Phone className="h-5 w-5" /> {t("call999")}</a>
                  <a href={smsLink(contacts, message)} className="btn btn-paper w-full min-h-[56px] text-lg"><MessageSquare className="h-5 w-5" /> {t("sendSms")}{contacts.length ? ` (${num(contacts.length, lang)})` : ""}</a>
                  <div className="grid grid-cols-2 gap-2">
                    <button onClick={toggleSiren} className="btn btn-paper text-sm">{sirenOn ? <><VolumeX className="h-4 w-4" /> {t("stopSiren")}</> : <><Siren className="h-4 w-4" /> {t("siren")}</>}</button>
                    <button onClick={showQr} className="btn btn-paper text-sm"><QrCode className="h-4 w-4" /> {t("showQr")}</button>
                    <button onClick={doChirp} disabled={chirping} className="btn btn-paper col-span-2 text-sm">
                      {chirping ? <><span className="spinner" /> {t("chirping")}</> : <><Volume2 className="h-4 w-4" /> {t("chirp")}</>}
                    </button>
                  </div>
                  {qr && (
                    <div className="panel p-3 text-center">
                      {/* eslint-disable-next-line @next/next/no-img-element -- data URL generated on the device */}
                      <img src={qr} alt="SOS QR code" className="mx-auto w-56" />
                      <p className="mt-1 text-sm">{t("qrHelp")}</p>
                    </div>
                  )}
                  <button onClick={imSafe} className="btn btn-sign w-full min-h-[56px] text-lg"><CheckCircle2 className="h-5 w-5" /> {t("imSafe")}</button>
                </div>
              )}

              <div className="mt-6 space-y-2.5">
                <ContactsSection />
                <SafeWalkSection />
                <HelpModeSection />
                <NearestSection />
              </div>
            </div>
          </section>
        </div>
      )}
    </>
  );
}

function Section({ icon, title, children, onOpen }: { icon: ReactNode; title: string; children: ReactNode; onOpen?: () => void }) {
  return (
    <details className="group panel-soft" onToggle={(e) => (e.currentTarget as HTMLDetailsElement).open && onOpen?.()}>
      <summary className="flex min-h-[52px] cursor-pointer list-none items-center gap-2 px-3 font-bold hover:bg-sage-tint [&::-webkit-details-marker]:hidden">
        <span className="grid h-8 w-8 place-items-center rounded-lg bg-olive-dark text-white">{icon}</span>
        <span className="flex-1">{title}</span>
        <ChevronDown className="h-4 w-4 transition-transform group-open:rotate-180" />
      </summary>
      <div className="space-y-2.5 border-t-[1.5px] border-stone p-3 text-sm">{children}</div>
    </details>
  );
}

function ContactsSection() {
  const { t } = useI18n();
  const [list, setList] = useState<Contact[]>(() => (typeof window === "undefined" ? [] : getContacts()));
  const [myName, setMyName] = useState(() => (typeof window === "undefined" ? "" : getMyName()));
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [tg, setTg] = useState<{ telegram: boolean; link: string | null; contacts: { name: string }[] } | null>(null);

  useEffect(() => {
    if (!navigator.onLine) return;
    fetch(`/api/contacts?user=${deviceId()}`).then((r) => r.json()).then(setTg).catch(() => {});
  }, []);

  const update = (next: Contact[]) => {
    setList(next);
    saveContacts(next);
  };

  return (
    <Section icon={<Users className="h-4 w-4" />} title={t("trustedContacts")}>
      <label className="block">
        <span className="sign-label text-muted">{t("yourName")}</span>
        <input value={myName} onChange={(e) => { setMyName(e.target.value); saveMyName(e.target.value); }} className="field mt-1" />
      </label>
      <p className="text-sm text-muted">{t("contactsHelp")}</p>
      {list.length > 0 && (
        <ul className="divide-y divide-line rounded-xl border-[1.5px] border-stone">
          {list.map((c, i) => (
            <li key={i} className="flex items-center justify-between px-2.5 py-2">
              <span className="font-semibold">{c.name} <span className="font-normal text-muted">· {c.phone}</span></span>
              <button onClick={() => update(list.filter((_, k) => k !== i))} className="min-h-[44px] rounded-lg px-2 text-sm font-bold text-danger-dark hover:bg-danger-tint">{t("remove")}</button>
            </li>
          ))}
        </ul>
      )}
      <form
        className="grid grid-cols-[1fr_1fr_auto] gap-1.5"
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim() || !/^\+?[\d\s-]{6,}$/.test(phone.trim())) return toast(t("contactInvalid"), "error");
          update([...list, { name: name.trim(), phone: phone.trim() }]);
          setName("");
          setPhone("");
          toast(t("contactAdded"), "success");
        }}
      >
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder={t("name")} className="field min-w-0" aria-label={t("name")} />
        <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="01XXXXXXXXX" inputMode="tel" className="field min-w-0" aria-label={t("phone")} />
        <button className="btn btn-sign px-3 text-sm">{t("add")}</button>
      </form>
      {tg && !tg.telegram && <p className="text-sm text-muted">{t("telegramOff")}</p>}
      {tg?.link && (
        <div className="rounded-xl border border-olive-dark bg-olive-tint p-2.5 text-sm">
          <p className="font-semibold">{t("telegramShare")}</p>
          <div className="mt-1.5 flex gap-1.5">
            <code className="min-w-0 flex-1 truncate rounded-lg border border-stone bg-card px-2 py-2">{tg.link}</code>
            <button onClick={() => { void navigator.clipboard?.writeText(tg.link!); toast(t("copied"), "success"); }} className="btn btn-paper min-h-[44px] px-2 text-sm">{t("copy")}</button>
          </div>
          <p className="mt-1.5">{t("telegramLinked")} {tg.contacts.length ? tg.contacts.map((c) => c.name).join(", ") : t("telegramNone")}</p>
        </div>
      )}
    </Section>
  );
}

interface WalkState { id: string; due_at: string; done?: boolean }

function SafeWalkSection() {
  const { t, lang } = useI18n();
  const [walk, setWalk] = useState<WalkState | null>(() => {
    try {
      return JSON.parse(localStorage.getItem("vig-walk") ?? "null");
    } catch {
      return null;
    }
  });
  const [time, setTime] = useState(() => {
    const d = new Date(Date.now() + 30 * 60000);
    return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  });
  const [busy, setBusy] = useState(false);
  const persist = (w: WalkState | null) => {
    setWalk(w);
    try {
      localStorage.setItem("vig-walk", JSON.stringify(w));
    } catch {}
  };

  // While the app is open, keep the server's "last seen" fresh.
  useEffect(() => {
    if (!walk || walk.done) return;
    const ping = async () => {
      const fix = await getPosition(5000);
      await fetch("/api/safewalk", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ user_id: deviceId(), action: "ping", id: walk.id, lat: fix?.lat, lng: fix?.lng }) }).catch(() => {});
    };
    void ping();
    const id = setInterval(ping, 60000);
    return () => clearInterval(id);
  }, [walk]);

  async function start() {
    setBusy(true);
    const [h, m] = time.split(":").map(Number);
    const due = new Date();
    due.setHours(h, m, 0, 0);
    if (due.getTime() < Date.now()) due.setDate(due.getDate() + 1);
    const fix = await getPosition(5000);
    const r = await fetch("/api/safewalk", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ user_id: deviceId(), action: "start", due_at: due.toISOString(), label: getMyName(), lat: fix?.lat, lng: fix?.lng }) }).catch(() => null);
    const data = r ? await r.json() : { error: t("offlineBanner") };
    setBusy(false);
    if (!r?.ok) return toast(data.error ?? "Error", "error");
    persist({ id: data.id, due_at: data.due_at });
    toast(t("timerStarted"), "success");
  }

  async function checkIn() {
    if (!walk) return;
    const fix = await getPosition(5000);
    await fetch("/api/safewalk", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ user_id: deviceId(), action: "checkin", id: walk.id, lat: fix?.lat, lng: fix?.lng }) }).catch(() => {});
    persist({ ...walk, done: true });
    toast(t("checkedIn"), "success");
  }

  const due = walk && new Intl.DateTimeFormat(lang === "bn" ? "bn-BD" : "en", { hour: "numeric", minute: "2-digit" }).format(new Date(walk.due_at));
  return (
    <Section icon={<Timer className="h-4 w-4" />} title={t("safeWalk")}>
      <p className="text-sm text-muted">{t("safeWalkHelp")}</p>
      {walk && !walk.done ? (
        <>
          <p className="text-base">{t("checkInBy")}: <b>{due}</b></p>
          <button onClick={checkIn} className="btn btn-sign w-full"><CheckCircle2 className="h-4 w-4" /> {t("checkIn")}</button>
        </>
      ) : (
        <>
          <label className="flex items-center gap-2 font-semibold">
            {t("arriveBy")} <input type="time" value={time} onChange={(e) => setTime(e.target.value)} className="field w-auto" />
          </label>
          <button onClick={start} disabled={busy} className="btn btn-paper w-full">{busy ? <span className="spinner" /> : <Timer className="h-4 w-4" />} {t("startTimer")}</button>
        </>
      )}
    </Section>
  );
}

function HelpModeSection() {
  const { t } = useI18n();
  const [on, setOn] = useState(false);
  const [heard, setHeard] = useState<{ text: string; status: string } | null>(null);
  const stop = useRef<(() => void) | null>(null);
  const seen = useRef<Map<string, number>>(new Map());

  async function toggle() {
    if (on) {
      stop.current?.();
      stop.current = null;
      setOn(false);
      return;
    }
    try {
      stop.current = await listen(async (text) => {
        const p = parseRelayPayload(text);
        if (!p) return;
        const last = seen.current.get(text) ?? 0;
        if (Date.now() - last < 120000) return; // the sender chirps 3 times
        seen.current.set(text, Date.now());
        const body = { payload: text, heard_at: new Date().toISOString() };
        let status = t("relayQueued");
        if (navigator.onLine) {
          const r = await fetch("/api/sos/relay", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
          if (r?.ok) status = t("relayed");
          else enqueue({ kind: "relay", body });
        } else enqueue({ kind: "relay", body });
        setHeard({ text: p.lat !== null && p.lng !== null ? `https://maps.google.com/?q=${p.lat},${p.lng}` : "", status });
        navigator.vibrate?.([300, 100, 300]);
      });
      setOn(true);
    } catch (e) {
      toast((e as Error).message, "error");
    }
  }

  return (
    <Section icon={<Ear className="h-4 w-4" />} title={t("helpMode")}>
      <p className="text-sm text-muted">{t("helpModeHelp")}</p>
      <button onClick={toggle} className={`btn w-full ${on ? "btn-signal" : "btn-paper"}`}>
        {on ? <><span className="spinner" /> {t("listening")} · {t("stopListening")}</> : <><Ear className="h-4 w-4" /> {t("helpMode")}</>}
      </button>
      {heard && (
        <div className="rounded-xl border border-stone bg-danger p-2.5 text-white" role="alert">
          <p className="font-bold">{t("heardSos")}</p>
          {heard.text && <a href={heard.text} target="_blank" rel="noreferrer" className="font-semibold underline">{t("openInMaps")}</a>}
          <p className="text-sm">{heard.status}</p>
        </div>
      )}
    </Section>
  );
}

interface Place { kind: "police" | "hospital"; name: string; name_bn: string; lat: number; lng: number; phone: string }

function NearestSection() {
  const { t, lang } = useI18n();
  const [list, setList] = useState<(Place & { d: number })[] | null>(null);
  async function load() {
    if (list) return;
    const [res, fix] = await Promise.all([fetch("/essentials.json").then((r) => r.json() as Promise<Place[]>).catch(() => []), getPosition(5000)]);
    const here = fix ?? { lat: 23.78, lng: 90.4 };
    const withD = res.map((p) => ({ ...p, d: haversine(here.lat, here.lng, p.lat, p.lng) })).sort((a, b) => a.d - b.d);
    setList([...withD.filter((p) => p.kind === "police").slice(0, 3), ...withD.filter((p) => p.kind === "hospital").slice(0, 3)]);
  }
  return (
    <Section icon={<Hospital className="h-4 w-4" />} title={t("nearestHelp")} onOpen={load}>
      <ul className="divide-y divide-line">
        {!list && <li className="py-2 text-muted"><span className="spinner" /></li>}
        {list?.map((p, i) => (
          <li key={i} className="flex items-center justify-between gap-2 py-2">
            <span className="flex min-w-0 items-center gap-2">
              {p.kind === "police" ? <Shield className="h-4 w-4 shrink-0 text-olive-dark" /> : <Hospital className="h-4 w-4 shrink-0 text-danger" />}
              <span className="min-w-0">
                <span className="block truncate font-semibold">{(lang === "bn" && p.name_bn) || p.name}</span>
                <span className="text-sm text-muted">{num(Math.round(p.d / 100) / 10, lang)} {t("km")}</span>
              </span>
            </span>
            <span className="flex shrink-0 gap-1.5">
              {p.phone && <a href={`tel:${p.phone}`} className="btn btn-paper min-h-[40px] px-2.5" aria-label={t("phone")}><Phone className="h-4 w-4" /></a>}
              <a href={`https://maps.google.com/?q=${p.lat},${p.lng}`} target="_blank" rel="noreferrer" className="btn btn-paper min-h-[40px] px-2.5" aria-label={t("openInMaps")}><MapPin className="h-4 w-4" /></a>
            </span>
          </li>
        ))}
      </ul>
    </Section>
  );
}
