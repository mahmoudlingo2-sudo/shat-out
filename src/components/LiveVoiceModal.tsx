import { useEffect, useMemo, useRef, useState } from "react";
import {
  Brain,
  Camera,
  CameraOff,
  Globe,
  Mic,
  MicOff,
  PhoneOff,
  RotateCcw,
  Volume2,
} from "lucide-react";
import {
  computeRmsLevel,
  downsampleFloat32,
  float32ToPcm16Base64,
  pcm16Base64ToFloat32,
} from "../lib/pcmAudio";

export interface LiveTranscriptTurn {
  role: "user" | "assistant";
  text: string;
}

export interface LiveVoiceOption {
  id: string;
  label: string;
  gender: "male" | "female";
  languageCode: string;
  accent?: string;
  isEgyptian: boolean;
}

interface LiveVoiceModalProps {
  open: boolean;
  onClose: (transcript: LiveTranscriptTurn[]) => void;
  preferredPersona: "eg-male" | "eg-female";
  onChangePersona: (persona: "eg-male" | "eg-female") => void;
}

type VoiceStatus = "connecting" | "listening" | "thinking" | "speaking" | "muted" | "error";

const DEFAULT_VOICES: LiveVoiceOption[] = [
  { id: "Charon", label: "كريم · رجل مصري", gender: "male", languageCode: "ar-EG", accent: "مصري", isEgyptian: true },
  { id: "Fenrir", label: "طارق · رجل مصري (دافئ)", gender: "male", languageCode: "ar-EG", accent: "مصري", isEgyptian: true },
  { id: "Puck", label: "عمر · شاب مصري (حيوي)", gender: "male", languageCode: "ar-EG", accent: "مصري", isEgyptian: true },
  { id: "Kore", label: "نور · أنثى مصرية", gender: "female", languageCode: "ar-EG", accent: "مصري", isEgyptian: true },
  { id: "Aoede", label: "سارة · أنثى مصرية (هادئة)", gender: "female", languageCode: "ar-EG", accent: "مصري", isEgyptian: true },
  { id: "Zephyr", label: "سلمى · أنثى ناعمة", gender: "female", languageCode: "ar-EG", accent: "مصري", isEgyptian: true },
];

export function LiveVoiceModal({
  open,
  onClose,
  preferredPersona,
  onChangePersona,
}: LiveVoiceModalProps) {
  const [voices, setVoices] = useState<LiveVoiceOption[]>(DEFAULT_VOICES);
  const [voice, setVoice] = useState(preferredPersona === "eg-female" ? "Kore" : "Charon");
  const [thinkingMode, setThinkingMode] = useState<"high" | "medium">("high");
  const [status, setStatus] = useState<VoiceStatus>("connecting");
  const [toolActivity, setToolActivity] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const [cameraOn, setCameraOn] = useState(false);
  const [userCaption, setUserCaption] = useState("");
  const [assistantCaption, setAssistantCaption] = useState("");
  const [sessionEpoch, setSessionEpoch] = useState(0);

  const gender: "male" | "female" = preferredPersona === "eg-female" ? "female" : "male";

  // Fetch real Egyptian / Arabic prebuilt voices from server catalog once
  useEffect(() => {
    if (!open) return;
    let active = true;
    fetch("/api/live-voices")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { voices?: LiveVoiceOption[] } | null) => {
        if (!active || !Array.isArray(data?.voices) || data.voices.length === 0) return;
        setVoices(data.voices);
        setVoice((curr) => {
          if (data.voices!.some((v) => v.id === curr && v.gender === gender)) return curr;
          const match = data.voices!.find((v) => v.gender === gender);
          return match?.id ?? data.voices![0].id;
        });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [open, gender]);

  const genderVoices = useMemo(() => {
    const filtered = voices.filter((v) => v.gender === gender);
    return filtered.length > 0 ? filtered : voices;
  }, [voices, gender]);

  // Refs for real-time audio callbacks (avoids stale closures)
  const wsRef = useRef<WebSocket | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const videoStreamRef = useRef<MediaStream | null>(null);
  const videoIntervalRef = useRef<number | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const nextStartTimeRef = useRef(0);
  const mutedRef = useRef(false);
  const micLevelRef = useRef(0);
  const speakingRef = useRef(false);
  const thinkingRef = useRef(false);
  const statusRef = useRef<VoiceStatus>("connecting");
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoElRef = useRef<HTMLVideoElement | null>(null);
  const animFrameRef = useRef<number | null>(null);

  const turnsRef = useRef<LiveTranscriptTurn[]>([]);
  const currentUserTurnRef = useRef("");
  const currentAiTurnRef = useRef("");

  const selectPersona = (nextPersona: "eg-male" | "eg-female") => {
    onChangePersona(nextPersona);
    const nextGender = nextPersona === "eg-female" ? "female" : "male";
    const firstMatch = voices.find((v) => v.gender === nextGender);
    if (firstMatch) {
      setVoice(firstMatch.id);
    } else {
      setVoice(nextGender === "female" ? "Kore" : "Charon");
    }
  };

  useEffect(() => {
    mutedRef.current = muted;
    if (statusRef.current !== "connecting" && statusRef.current !== "error") {
      const next: VoiceStatus = muted
        ? "muted"
        : speakingRef.current
          ? "speaking"
          : thinkingRef.current
            ? "thinking"
            : "listening";
      statusRef.current = next;
      setStatus(next);
    }
  }, [muted]);

  const stopAllPlayback = () => {
    for (const node of activeSourcesRef.current) {
      try {
        node.stop();
      } catch {
        // ignore already stopped
      }
    }
    activeSourcesRef.current.clear();
    nextStartTimeRef.current = 0;
    speakingRef.current = false;
    if (statusRef.current === "speaking") {
      const next: VoiceStatus = mutedRef.current
        ? "muted"
        : thinkingRef.current
          ? "thinking"
          : "listening";
      statusRef.current = next;
      setStatus(next);
    }
  };

  const stopCamera = () => {
    if (videoIntervalRef.current !== null) {
      window.clearInterval(videoIntervalRef.current);
      videoIntervalRef.current = null;
    }
    if (videoStreamRef.current) {
      videoStreamRef.current.getTracks().forEach((t) => t.stop());
      videoStreamRef.current = null;
    }
    if (videoElRef.current) {
      videoElRef.current.srcObject = null;
    }
    setCameraOn(false);
  };

  const toggleCamera = async () => {
    if (cameraOn) {
      stopCamera();
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment", width: { ideal: 640 }, height: { ideal: 480 } },
      });
      videoStreamRef.current = stream;
      setCameraOn(true);

      const video = videoElRef.current;
      if (video) {
        video.srcObject = stream;
        await video.play().catch(() => {});
      }

      const captureCanvas = document.createElement("canvas");
      videoIntervalRef.current = window.setInterval(() => {
        const ws = wsRef.current;
        const vid = videoElRef.current;
        if (!ws || ws.readyState !== WebSocket.OPEN || !vid || vid.videoWidth === 0) return;

        const targetWidth = Math.min(640, vid.videoWidth);
        const scale = targetWidth / vid.videoWidth;
        captureCanvas.width = targetWidth;
        captureCanvas.height = Math.round(vid.videoHeight * scale);
        const ctx = captureCanvas.getContext("2d");
        if (!ctx) return;
        ctx.drawImage(vid, 0, 0, captureCanvas.width, captureCanvas.height);
        const dataUrl = captureCanvas.toDataURL("image/jpeg", 0.65);
        const base64 = dataUrl.includes(",") ? dataUrl.split(",")[1] : dataUrl;
        ws.send(JSON.stringify({ type: "video", data: base64 }));
      }, 1000);
    } catch {
      setError("تعذر تشغيل الكاميرا. تأكد من منح الإذن في المتصفح.");
    }
  };

  const flushUserTurn = () => {
    const txt = currentUserTurnRef.current.trim();
    if (txt) {
      turnsRef.current.push({ role: "user", text: txt });
      currentUserTurnRef.current = "";
    }
  };

  const flushAiTurn = () => {
    const txt = currentAiTurnRef.current.trim();
    if (txt) {
      turnsRef.current.push({ role: "assistant", text: txt });
      currentAiTurnRef.current = "";
    }
  };

  // Main live voice session lifecycle
  useEffect(() => {
    if (!open) return;

    let cancelled = false;
    setError(null);
    setToolActivity(null);
    setStatus("connecting");
    statusRef.current = "connecting";
    thinkingRef.current = false;
    setUserCaption("");
    setAssistantCaption("");
    currentUserTurnRef.current = "";
    currentAiTurnRef.current = "";

    const cleanup = () => {
      stopAllPlayback();
      stopCamera();
      if (processorRef.current) {
        try {
          processorRef.current.disconnect();
        } catch {
          // ignore
        }
        processorRef.current = null;
      }
      if (micStreamRef.current) {
        micStreamRef.current.getTracks().forEach((t) => t.stop());
        micStreamRef.current = null;
      }
      if (wsRef.current) {
        try {
          wsRef.current.close();
        } catch {
          // ignore
        }
        wsRef.current = null;
      }
      if (inputCtxRef.current) {
        inputCtxRef.current.close().catch(() => {});
        inputCtxRef.current = null;
      }
      if (outputCtxRef.current) {
        outputCtxRef.current.close().catch(() => {});
        outputCtxRef.current = null;
      }
      analyserRef.current = null;
    };

    const start = async () => {
      try {
        const micStream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
        if (cancelled) {
          micStream.getTracks().forEach((t) => t.stop());
          return;
        }
        micStreamRef.current = micStream;

        const inputCtx = new AudioContext({ sampleRate: 16000 });
        const outputCtx = new AudioContext({ sampleRate: 24000 });
        await inputCtx.resume().catch(() => {});
        await outputCtx.resume().catch(() => {});
        inputCtxRef.current = inputCtx;
        outputCtxRef.current = outputCtx;

        const analyser = outputCtx.createAnalyser();
        analyser.fftSize = 256;
        analyser.connect(outputCtx.destination);
        analyserRef.current = analyser;

        const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
        const params = new URLSearchParams({
          voice,
          gender,
          dialect: "eg",
          thinking: thinkingMode,
        });
        const ws = new WebSocket(`${protocol}//${window.location.host}/ws/live?${params.toString()}`);
        wsRef.current = ws;

        ws.onmessage = (event) => {
          if (cancelled) return;
          let msg: Record<string, unknown>;
          try {
            msg = JSON.parse(String(event.data)) as Record<string, unknown>;
          } catch {
            return;
          }

          if (msg.type === "ready") {
            const next: VoiceStatus = mutedRef.current ? "muted" : "listening";
            statusRef.current = next;
            setStatus(next);
          } else if (msg.type === "toolActivity" && typeof msg.label === "string") {
            setToolActivity(msg.label);
          } else if (msg.type === "interactionStatus") {
            if (msg.status === "thinking") {
              thinkingRef.current = true;
              if (!speakingRef.current && !mutedRef.current) {
                statusRef.current = "thinking";
                setStatus("thinking");
              }
            } else {
              thinkingRef.current = false;
              setToolActivity(null);
              if (!speakingRef.current) {
                const next: VoiceStatus = mutedRef.current ? "muted" : "listening";
                statusRef.current = next;
                setStatus(next);
              }
            }
          } else if (msg.type === "audio" && typeof msg.data === "string") {
            const ctx = outputCtxRef.current;
            const outNode = analyserRef.current;
            if (!ctx || !outNode) return;

            const samples = pcm16Base64ToFloat32(msg.data);
            const buffer = ctx.createBuffer(1, samples.length, 24000);
            buffer.copyToChannel(samples, 0);

            const source = ctx.createBufferSource();
            source.buffer = buffer;
            source.connect(outNode);

            const startAt = Math.max(ctx.currentTime, nextStartTimeRef.current);
            source.start(startAt);
            nextStartTimeRef.current = startAt + buffer.duration;
            activeSourcesRef.current.add(source);

            speakingRef.current = true;
            if (statusRef.current !== "speaking") {
              statusRef.current = "speaking";
              setStatus("speaking");
            }

            source.onended = () => {
              activeSourcesRef.current.delete(source);
              if (activeSourcesRef.current.size === 0) {
                speakingRef.current = false;
                if (statusRef.current === "speaking") {
                  const next: VoiceStatus = mutedRef.current
                    ? "muted"
                    : thinkingRef.current
                      ? "thinking"
                      : "listening";
                  statusRef.current = next;
                  setStatus(next);
                }
              }
            };
          } else if (msg.type === "interrupted") {
            stopAllPlayback();
            flushAiTurn();
            setToolActivity(null);
          } else if (msg.type === "inputTranscript" && typeof msg.text === "string") {
            flushAiTurn();
            currentUserTurnRef.current += msg.text;
            setUserCaption(currentUserTurnRef.current.trim());
          } else if (msg.type === "outputTranscript" && typeof msg.text === "string") {
            flushUserTurn();
            currentAiTurnRef.current += msg.text;
            setAssistantCaption(currentAiTurnRef.current.trim());
          } else if (msg.type === "turnComplete") {
            flushUserTurn();
            flushAiTurn();
          } else if (msg.type === "error" && typeof msg.message === "string") {
            setError(msg.message);
            statusRef.current = "error";
            setStatus("error");
          }
        };

        ws.onerror = () => {
          if (!cancelled) {
            setError("تعذر الاتصال بخدمة المحادثة الصوتية المباشرة.");
            statusRef.current = "error";
            setStatus("error");
          }
        };

        ws.onclose = () => {
          if (!cancelled && statusRef.current !== "error") {
            setError("انقطع الاتصال الصوتي. اضغط إعادة للمتابعة.");
            statusRef.current = "error";
            setStatus("error");
          }
        };

        // Capture mic audio at 16kHz PCM LE
        const micSource = inputCtx.createMediaStreamSource(micStream);
        const processor = inputCtx.createScriptProcessor(4096, 1, 1);
        const silentGain = inputCtx.createGain();
        silentGain.gain.value = 0;
        processorRef.current = processor;

        micSource.connect(processor);
        processor.connect(silentGain);
        silentGain.connect(inputCtx.destination);

        processor.onaudioprocess = (ev) => {
          if (cancelled) return;
          const raw = ev.inputBuffer.getChannelData(0);
          if (mutedRef.current) {
            micLevelRef.current = 0;
            return;
          }
          micLevelRef.current = computeRmsLevel(raw);

          if (ws.readyState === WebSocket.OPEN) {
            const downsampled = downsampleFloat32(raw, inputCtx.sampleRate, 16000);
            const base64 = float32ToPcm16Base64(downsampled);
            ws.send(JSON.stringify({ type: "audio", data: base64 }));
          }
        };
      } catch {
        if (!cancelled) {
          setError("يرجى السماح بالوصول إلى الميكروفون لبدء المحادثة الصوتية.");
          statusRef.current = "error";
          setStatus("error");
        }
      }
    };

    start();

    return () => {
      cancelled = true;
      flushUserTurn();
      flushAiTurn();
      cleanup();
    };
  }, [open, voice, gender, thinkingMode, sessionEpoch]);

  // Smooth audio-reactive orb animation loop driven by real mic/output levels
  useEffect(() => {
    if (!open) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const freqData = new Uint8Array(128);
    let smoothLevel = 0;
    let phase = 0;

    const render = () => {
      let targetLevel = micLevelRef.current;
      if (speakingRef.current && analyserRef.current) {
        analyserRef.current.getByteFrequencyData(freqData);
        let sum = 0;
        for (let i = 0; i < 48; i++) sum += freqData[i];
        targetLevel = Math.min(1, (sum / (48 * 255)) * 1.9);
      } else if (thinkingRef.current && !speakingRef.current) {
        targetLevel = 0.22 + Math.sin(phase * 2.2) * 0.1;
      }

      smoothLevel += (targetLevel - smoothLevel) * 0.22;
      phase += speakingRef.current ? 0.058 : thinkingRef.current ? 0.045 : 0.022;

      const dpr = window.devicePixelRatio || 1;
      const size = 268;
      if (canvas.width !== size * dpr || canvas.height !== size * dpr) {
        canvas.width = size * dpr;
        canvas.height = size * dpr;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }

      ctx.clearRect(0, 0, size, size);
      const cx = size / 2;
      const cy = size / 2;
      const baseRadius = 68 + smoothLevel * 26;

      for (let ring = 2; ring >= 0; ring--) {
        const ringRadius = baseRadius + ring * (13 + smoothLevel * 18);
        const alpha = (0.18 - ring * 0.05) + smoothLevel * 0.14;
        ctx.beginPath();
        for (let a = 0; a <= Math.PI * 2 + 0.1; a += 0.08) {
          const wave =
            Math.sin(a * (3 + ring) + phase * (ring % 2 === 0 ? 1 : -1.2)) *
            (2.2 + smoothLevel * 10);
          const r = ringRadius + wave;
          const x = cx + Math.cos(a) * r;
          const y = cy + Math.sin(a) * r;
          if (a === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.fillStyle =
          statusRef.current === "muted"
            ? `rgba(100, 116, 139, ${alpha})`
            : speakingRef.current
              ? `rgba(20, 184, 166, ${alpha + 0.08})`
              : thinkingRef.current
                ? `rgba(56, 189, 248, ${alpha + 0.05})`
                : `rgba(15, 118, 110, ${alpha})`;
        ctx.fill();
      }

      const grad = ctx.createRadialGradient(
        cx - baseRadius * 0.25,
        cy - baseRadius * 0.25,
        baseRadius * 0.15,
        cx,
        cy,
        baseRadius
      );
      if (statusRef.current === "muted") {
        grad.addColorStop(0, "#94a3b8");
        grad.addColorStop(1, "#334155");
      } else if (statusRef.current === "error") {
        grad.addColorStop(0, "#fda4af");
        grad.addColorStop(1, "#be123c");
      } else if (speakingRef.current) {
        grad.addColorStop(0, "#99f6e4");
        grad.addColorStop(0.55, "#14b8a6");
        grad.addColorStop(1, "#0f766e");
      } else if (thinkingRef.current) {
        grad.addColorStop(0, "#bae6fd");
        grad.addColorStop(0.55, "#0284c7");
        grad.addColorStop(1, "#0f766e");
      } else {
        grad.addColorStop(0, "#5eead4");
        grad.addColorStop(0.6, "#0d9488");
        grad.addColorStop(1, "#115e59");
      }

      ctx.beginPath();
      ctx.arc(cx, cy, baseRadius, 0, Math.PI * 2);
      ctx.fillStyle = grad;
      ctx.fill();

      animFrameRef.current = requestAnimationFrame(render);
    };

    animFrameRef.current = requestAnimationFrame(render);
    return () => {
      if (animFrameRef.current !== null) cancelAnimationFrame(animFrameRef.current);
    };
  }, [open]);

  if (!open) return null;

  const handleClose = () => {
    flushUserTurn();
    flushAiTurn();
    const captured = [...turnsRef.current];
    turnsRef.current = [];
    onClose(captured);
  };

  const assistantName = gender === "female" ? "نور" : "كريم";

  const statusText =
    status === "connecting"
      ? "جاري الاتصال الصوتي..."
      : status === "thinking"
        ? `${assistantName} ${gender === "female" ? "بتفكّر" : "بيفكّر"} بعمق...`
        : status === "speaking"
          ? `${assistantName} ${gender === "female" ? "بتتكلم" : "بيتكلم"} الآن`
          : status === "muted"
            ? "الميكروفون مكتوم"
            : status === "error"
              ? "حدث انقطاع"
              : `${assistantName} ${gender === "female" ? "بتسمعك" : "بيسمعك"} — اتكلم براحتك`;

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-50 flex flex-col bg-slate-950 text-white"
      role="dialog"
      aria-modal="true"
      aria-label="المحادثة الصوتية المباشرة"
    >
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-3 border-b border-slate-800/80 shrink-0">
        <div className="flex items-center gap-2 text-sm font-semibold whitespace-nowrap">
          <Volume2 className="w-4.5 h-4.5 text-teal-400" />
          <span>مكالمة صوتية ذكية</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Egyptian Male / Female segmented control */}
          <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-900 border border-slate-800">
            <button
              type="button"
              onClick={() => selectPersona("eg-male")}
              className={`px-3 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                gender === "male"
                  ? "bg-teal-500 text-slate-950"
                  : "text-slate-300 hover:text-white"
              }`}
            >
              رجل مصري
            </button>
            <button
              type="button"
              onClick={() => selectPersona("eg-female")}
              className={`px-3 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                gender === "female"
                  ? "bg-teal-500 text-slate-950"
                  : "text-slate-300 hover:text-white"
              }`}
            >
              أنثى مصرية
            </button>
          </div>

          {/* Specific Voice Picker */}
          <select
            value={voice}
            onChange={(e) => setVoice(e.target.value)}
            aria-label="اختيار نبرة الصوت"
            className="text-xs px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500/50 cursor-pointer max-w-[180px]"
          >
            {genderVoices.map((v) => (
              <option key={v.id} value={v.id}>
                {v.label}
              </option>
            ))}
          </select>

          {/* Deep Thinking toggle */}
          <button
            type="button"
            onClick={() => setThinkingMode((m) => (m === "high" ? "medium" : "high"))}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap cursor-pointer ${
              thinkingMode === "high"
                ? "bg-sky-500/15 border-sky-500/40 text-sky-300"
                : "bg-slate-900 border-slate-700 text-slate-300 hover:text-white"
            }`}
            title="تفعيل أعلى مستوى تفكير وبحث حي"
          >
            <Brain className="w-3.5 h-3.5" />
            <span>{thinkingMode === "high" ? "ذكاء فائق" : "رد سريع"}</span>
          </button>
        </div>
      </div>

      {/* Center Stage */}
      <div className="flex-1 min-h-0 flex flex-col items-center justify-center px-6 py-6 gap-5 relative overflow-hidden">
        <video
          ref={videoElRef}
          autoPlay
          playsInline
          muted
          className={`${
            cameraOn ? "block" : "hidden"
          } w-44 h-32 object-cover rounded-xl border border-slate-700 shadow-lg sm:absolute sm:top-6 sm:left-6`}
        />

        <canvas
          ref={canvasRef}
          style={{ width: 268, height: 268 }}
          className="max-w-full"
        />

        <div className="text-center space-y-1.5 max-w-xl">
          <p className="text-lg font-semibold text-white">{statusText}</p>
          {toolActivity ? (
            <p className="inline-flex items-center justify-center gap-1.5 text-xs text-sky-300">
              <Globe className="w-3.5 h-3.5" />
              <span>{toolActivity}</span>
            </p>
          ) : (
            <p className="text-xs text-slate-400">
              مزوّد بالتفكير العميق والبحث المباشر في الويب والحساب الدقيق · يمكنك المقاطعة في أي لحظة
            </p>
          )}
        </div>

        {/* Live Captions */}
        <div className="w-full max-w-xl min-h-[76px] flex flex-col items-center justify-center gap-2 text-center">
          {error ? (
            <div className="px-4 py-3 rounded-xl bg-rose-950/60 border border-rose-800/70 text-sm text-rose-200 flex items-center gap-3">
              <span>{error}</span>
              <button
                type="button"
                onClick={() => setSessionEpoch((n) => n + 1)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-800 hover:bg-rose-700 text-xs font-medium text-white cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>إعادة</span>
              </button>
            </div>
          ) : (
            <>
              {userCaption && (
                <p className="text-sm text-slate-400 leading-relaxed line-clamp-2">
                  أنت: {userCaption}
                </p>
              )}
              {assistantCaption && (
                <p className="text-[15px] text-teal-100 leading-relaxed line-clamp-3">
                  {assistantCaption}
                </p>
              )}
            </>
          )}
        </div>
      </div>

      {/* Bottom Controls */}
      <div className="flex items-center justify-center gap-5 px-6 py-6 shrink-0">
        <button
          type="button"
          onClick={() => setMuted((m) => !m)}
          className={`w-14 h-14 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
            muted
              ? "bg-amber-500 text-slate-950 hover:bg-amber-400"
              : "bg-slate-800 text-white hover:bg-slate-700"
          }`}
          aria-label={muted ? "إلغاء الكتم" : "كتم الميكروفون"}
          title={muted ? "إلغاء الكتم" : "كتم الميكروفون"}
        >
          {muted ? <MicOff className="w-6 h-6" /> : <Mic className="w-6 h-6" />}
        </button>

        <button
          type="button"
          onClick={handleClose}
          className="w-16 h-16 rounded-full bg-rose-600 hover:bg-rose-500 text-white flex items-center justify-center transition-colors cursor-pointer"
          aria-label="إنهاء المكالمة الصوتية"
          title="إنهاء المكالمة الصوتية"
        >
          <PhoneOff className="w-7 h-7" />
        </button>

        <button
          type="button"
          onClick={toggleCamera}
          className={`w-14 h-14 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
            cameraOn
              ? "bg-teal-500 text-slate-950 hover:bg-teal-400"
              : "bg-slate-800 text-white hover:bg-slate-700"
          }`}
          aria-label={cameraOn ? "إيقاف الكاميرا" : "مشاركة الكاميرا"}
          title={cameraOn ? "إيقاف الكاميرا" : "مشاركة الكاميرا"}
        >
          {cameraOn ? <Camera className="w-6 h-6" /> : <CameraOff className="w-6 h-6" />}
        </button>
      </div>
    </div>
  );
}
