import { useCallback, useEffect, useRef, useState } from "react";
import { fetchRecording, liveLostMessage, openLive, stepAtFrame, videoUrl } from "../api";
import type { EndReason, Level, LiveEnd, Mode, Recording, StepData } from "../types";
import { ActionPanel } from "./ActionPanel";
import { ValueChart } from "./ValueChart";

interface Props {
  stage: Level;
  mode: Mode;
  /** Try to fall back to recordings; resolves true if that worked. */
  onLiveLost: () => Promise<boolean>;
}

type Status = "idle" | "playing" | "ended";

const FRAME_MS = 1000 / 60;
const VALUE_HISTORY = 150;

async function decode(b64: string): Promise<ImageBitmap> {
  const blob = await (await fetch(`data:image/jpeg;base64,${b64}`)).blob();
  return createImageBitmap(blob);
}

const END_TEXT: Record<EndReason, string> = {
  flag: "HopBot chạm cờ. Qua màn!",
  dead: "HopBot hỏng mất rồi.",
  stalled: "HopBot đứng yên quá lâu.",
  time: "Hết giờ.",
  stopped: "Đã dừng.",
};

function endText(end: LiveEnd | null, flag: boolean): string {
  if (flag) return END_TEXT.flag;
  return end ? END_TEXT[end.reason] : "Đã dừng.";
}

export function GamePlayer({ stage, mode, onLiveLost }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const stopRef = useRef<(() => void) | null>(null);
  const queueRef = useRef<{ img: ImageBitmap; step?: StepData }[]>([]);
  const decodeChain = useRef<Promise<void>>(Promise.resolve());
  const [status, setStatus] = useState<Status>("idle");
  const [step, setStep] = useState<StepData | null>(null);
  const [values, setValues] = useState<number[]>([]);
  const [end, setEnd] = useState<LiveEnd | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [recording, setRecording] = useState<Recording | null>(null);

  const show = useCallback((s: StepData) => {
    setStep(s);
    setValues((v) => [...v.slice(-(VALUE_HISTORY - 1)), s.value]);
  }, []);

  // Static mode: load the recorded per-step data for this stage.
  useEffect(() => {
    if (mode !== "static") return;
    fetchRecording(stage).then(setRecording, (e) => setError(String(e.message ?? e)));
  }, [mode, stage]);

  // Live mode: draw queued frames at 60 fps; a frame that starts a step also updates the panel.
  useEffect(() => {
    if (mode !== "live") return;
    let raf = 0;
    let last = 0;
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (now - last < FRAME_MS - 1) return;
      last = now;
      const next = queueRef.current.shift();
      if (!next) return;
      canvasRef.current?.getContext("2d")?.drawImage(next.img, 0, 0);
      next.img.close();
      if (next.step) show(next.step);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [mode, show]);

  // Static mode: keep the panel in sync with the video.
  useEffect(() => {
    if (mode !== "static" || !recording) return;
    let raf = 0;
    let lastT = -1;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const v = videoRef.current;
      if (!v) return;
      const s = stepAtFrame(recording.steps, Math.floor(v.currentTime * recording.fps));
      if (s && s.t !== lastT) {
        if (s.t < lastT) setValues([]);
        lastT = s.t;
        show(s);
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [mode, recording, show]);

  useEffect(() => () => stopRef.current?.(), []);

  function reset() {
    setStep(null);
    setValues([]);
    setEnd(null);
    setError(null);
  }

  function play() {
    reset();
    setStatus("playing");
    if (mode === "static") {
      const v = videoRef.current!;
      v.currentTime = 0;
      v.play().catch(() => setError("Trình duyệt chặn phát video. Bấm Chơi lần nữa."));
      return;
    }
    queueRef.current = [];
    stopRef.current = openLive(stage.id, {
      onStep: (m) => {
        // Decode in arrival order so frames never swap places.
        decodeChain.current = decodeChain.current.then(async () => {
          const imgs = await Promise.all(m.frames.map(decode));
          imgs.forEach((img, i) => queueRef.current.push({ img, step: i === 0 ? m : undefined }));
        });
      },
      onEnd: (m) => {
        setEnd(m);
        setStatus("ended");
        stopRef.current = null;
      },
      onError: (msg) => {
        setError(msg);
        setStatus("idle");
        stopRef.current = null;
        onLiveLost().then((switched) => setError(liveLostMessage(msg, switched)));
      },
    });
  }

  function stop() {
    if (mode === "static") videoRef.current?.pause();
    else stopRef.current?.();
    setStatus("ended");
  }

  const flag = step?.flag_get ?? false;

  return (
    <section className="player" aria-label={`Màn ${stage.id}`}>
      <div className="screen-col">
        <div className="screen">
          {mode === "live" ? (
            <canvas ref={canvasRef} width={256} height={240} aria-label="Màn hình game" />
          ) : (
            <video
              ref={videoRef}
              src={videoUrl(stage)}
              width={256}
              height={240}
              muted
              playsInline
              preload="auto"
              onEnded={() => setStatus("ended")}
              aria-label="Bản ghi màn chơi"
            />
          )}
          {status === "idle" && (
            <div className="screen-overlay">
              <span>{stage.id} · {stage.name}</span>
            </div>
          )}
        </div>
        <div className="transport">
          {status === "playing" ? (
            <button className="btn" onClick={stop}>
              Dừng
            </button>
          ) : (
            <button className="btn btn-primary" onClick={play}>
              {status === "ended" ? "Chơi lại" : "Chơi"}
            </button>
          )}
          {status === "ended" && <span className={flag ? "result win" : "result"}>{endText(end, flag)}</span>}
        </div>
        {error && <p className="error">{error}</p>}
      </div>

      <aside className="mind" aria-label="Agent đang nghĩ gì">
        <ActionPanel step={step} />
        <ValueChart values={values} />
        <div className="progress" aria-label="Tiến độ tới cờ">
          <span style={{ width: `${((step?.progress ?? 0) * 100).toFixed(1)}%` }} />
        </div>
        <dl className="stats">
          <div>
            <dt>Tiến độ</dt>
            <dd>{Math.round((step?.progress ?? 0) * 100)}%</dd>
          </div>
          <div>
            <dt>Xu</dt>
            <dd>{step?.coins ?? 0}</dd>
          </div>
          <div>
            <dt>Cờ</dt>
            <dd>{flag ? "Đã chạm" : "Chưa"}</dd>
          </div>
        </dl>
      </aside>
    </section>
  );
}
