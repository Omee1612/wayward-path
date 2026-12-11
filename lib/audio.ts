"use client";

/** Siren and data-over-sound (ggwave) for the offline SOS. */

let ctx: AudioContext | null = null;
const audio = () => (ctx ??= new AudioContext());

/** Loud two-tone siren. Returns a stop function. */
export function startSiren(): () => void {
  const ac = audio();
  void ac.resume();
  const osc = ac.createOscillator();
  const lfo = ac.createOscillator();
  const lfoGain = ac.createGain();
  const out = ac.createGain();
  osc.type = "square";
  osc.frequency.value = 1000;
  lfo.frequency.value = 1.5; // wail speed
  lfoGain.gain.value = 450; // sweep 550–1450 Hz
  out.gain.value = 0.9;
  lfo.connect(lfoGain).connect(osc.frequency);
  osc.connect(out).connect(ac.destination);
  osc.start();
  lfo.start();
  return () => {
    osc.stop();
    lfo.stop();
    out.disconnect();
  };
}

// ---------- ggwave ----------

interface Ggwave {
  getDefaultParameters(): { sampleRateInp: number; sampleRateOut: number };
  init(p: object): number;
  encode(inst: number, text: string, protocol: unknown, volume: number): Int8Array;
  decode(inst: number, data: Int8Array): Uint8Array | null;
  disableLog(): void;
  ProtocolId: Record<string, unknown>;
}

let gg: Promise<{ api: Ggwave; inst: number }> | null = null;

/** ggwave ships as a single Emscripten file (public/ggwave.js); load it on demand, the service worker caches it. */
function loadGgwave(): Promise<{ api: Ggwave; inst: number }> {
  gg ??= new Promise((resolve, reject) => {
    const w = window as unknown as { ggwave_factory?: () => Promise<Ggwave> };
    const init = () =>
      w.ggwave_factory!().then((api) => {
        api.disableLog();
        const p = api.getDefaultParameters();
        p.sampleRateInp = audio().sampleRate;
        p.sampleRateOut = audio().sampleRate;
        resolve({ api, inst: api.init(p) });
      }, reject);
    if (w.ggwave_factory) return void init();
    const s = document.createElement("script");
    s.src = "/ggwave.js";
    s.onload = init;
    s.onerror = () => reject(new Error("Could not load ggwave"));
    document.head.appendChild(s);
  });
  return gg;
}

// ggwave works on raw sample bytes: Float32 audio <-> Int8 views of the same buffer.
const bytesOf = (f: Float32Array) => new Int8Array(f.buffer.slice(f.byteOffset, f.byteOffset + f.byteLength));
const floatsOf = (b: Int8Array) => new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));

/** Play `text` as an audible chirp (~2.5 s). Resolves when playback ends. */
export async function chirp(text: string): Promise<void> {
  const { api, inst } = await loadGgwave();
  const ac = audio();
  await ac.resume();
  const samples = floatsOf(api.encode(inst, text, api.ProtocolId.GGWAVE_PROTOCOL_AUDIBLE_FAST, 25));
  const buf = ac.createBuffer(1, samples.length, ac.sampleRate);
  buf.getChannelData(0).set(samples);
  const src = ac.createBufferSource();
  src.buffer = buf;
  src.connect(ac.destination);
  await new Promise<void>((r) => {
    src.onended = () => r();
    src.start();
  });
}

/** Self-check without speakers: encode then decode in memory. */
export async function ggwaveLoopback(text: string): Promise<string | null> {
  const { api, inst } = await loadGgwave();
  const res = api.decode(inst, api.encode(inst, text, api.ProtocolId.GGWAVE_PROTOCOL_AUDIBLE_FAST, 25));
  return res && res.length ? new TextDecoder().decode(res) : null;
}

/** Listen on the microphone for chirps. Returns a stop function. */
export async function listen(onMessage: (text: string) => void): Promise<() => void> {
  const { api, inst } = await loadGgwave();
  const ac = audio();
  await ac.resume();
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
  const source = ac.createMediaStreamSource(stream);
  // shortcut: ScriptProcessorNode is deprecated but universally supported; move to an AudioWorklet if it's ever removed.
  const proc = ac.createScriptProcessor(1024, 1, 1);
  proc.onaudioprocess = (e) => {
    const res = api.decode(inst, bytesOf(e.inputBuffer.getChannelData(0)));
    if (res && res.length) onMessage(new TextDecoder().decode(res));
  };
  const mute = ac.createGain();
  mute.gain.value = 0;
  source.connect(proc).connect(mute).connect(ac.destination);
  return () => {
    proc.disconnect();
    source.disconnect();
    stream.getTracks().forEach((t) => t.stop());
  };
}
