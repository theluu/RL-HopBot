import { useEffect, useMemo, useRef, useState } from "react";
import { ACTION_BUTTONS, NO_BUTTONS } from "../game/actions";
import aiRuns from "../game/ai-runs.json";
import { Game } from "../game/engine";
import { KeyInput } from "../game/input";
import { loadLevel } from "../game/levels";
import { aiFinishFrame, bestTimes, formatTime, FPS, raceResult } from "../game/race";
import { draw } from "../game/render";
import type { Level as LevelInfo } from "../types";

const RUNS = aiRuns as Record<string, number[]>;
const STEP_MS = 1000 / FPS;
const RESPAWN_FRAMES = 30;
const best = bestTimes(localStorage);

type Phase = "ready" | "playing" | "done";

const TOUCH = [
  { code: "ArrowLeft", label: "←", name: "Sang trái" },
  { code: "ArrowRight", label: "→", name: "Sang phải" },
  { code: "ShiftLeft", label: "Chạy", name: "Chạy nhanh" },
  { code: "Space", label: "Nhảy", name: "Nhảy" },
];

export function PlayYourself({ level }: { level: LevelInfo }) {
  const lv = useMemo(() => loadLevel(level.id), [level.id]);
  const aiActions = RUNS[level.id] ?? [];
  const aiFrames = useMemo(() => aiFinishFrame(lv, aiActions), [lv, aiActions]);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const input = useRef(new KeyInput());
  const [phase, setPhase] = useState<Phase>("ready");
  const [showGhost, setShowGhost] = useState(true);
  const [hud, setHud] = useState({ frames: 0, deaths: 0, progress: 0, aiProgress: 0 });
  const [result, setResult] = useState<{ frames: number; deaths: number; record: boolean } | null>(null);
  const sim = useRef({ player: new Game(lv), ghost: new Game(lv), frames: 0, deaths: 0, deadFor: 0 });
  const phaseRef = useRef<Phase>("ready");
  phaseRef.current = phase;
  const ghostRef = useRef(showGhost);
  ghostRef.current = showGhost;

  function reset() {
    sim.current = { player: new Game(lv), ghost: new Game(lv), frames: 0, deaths: 0, deadFor: 0 };
    input.current.releaseAll();
    setResult(null);
    setHud({ frames: 0, deaths: 0, progress: 0, aiProgress: 0 });
    setPhase("ready");
  }

  useEffect(reset, [lv]); // eslint-disable-line react-hooks/exhaustive-deps

  // Keyboard: game keys only while this view is open; R restarts.
  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      if (e.code === "KeyR") return reset();
      if (e.code === "Escape") return setPhase((p) => (p === "playing" ? "ready" : p));
      if (input.current.down(e.code)) {
        e.preventDefault();
        if (phaseRef.current === "ready") setPhase("playing");
      }
    };
    const onUp = (e: KeyboardEvent) => {
      if (input.current.up(e.code)) e.preventDefault();
    };
    const onBlur = () => input.current.releaseAll();
    window.addEventListener("keydown", onDown);
    window.addEventListener("keyup", onUp);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onDown);
      window.removeEventListener("keyup", onUp);
      window.removeEventListener("blur", onBlur);
    };
  }, [lv]); // eslint-disable-line react-hooks/exhaustive-deps

  // Fixed-step simulation at 60 fps; at most 5 catch-up frames per animation frame.
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    let acc = 0;
    let hudTick = 0;
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const s = sim.current;
      acc = Math.min(acc + now - last, STEP_MS * 5);
      last = now;
      while (phaseRef.current === "playing" && acc >= STEP_MS) {
        acc -= STEP_MS;
        s.frames++;
        const k = s.ghost.frame;
        if (!s.ghost.done && Math.floor(k / 4) < aiActions.length) s.ghost.tick(ACTION_BUTTONS[aiActions[Math.floor(k / 4)]]);
        if (s.player.dead) {
          if (++s.deadFor >= RESPAWN_FRAMES) {
            s.player = new Game(lv);
            s.deadFor = 0;
          }
          continue;
        }
        s.player.tick(input.current.buttons());
        if (s.player.dead) s.deaths++;
        if (s.player.won) {
          const record = best.offer(level.id, s.frames);
          setResult({ frames: s.frames, deaths: s.deaths, record });
          setPhase("done");
          break;
        }
      }
      if (phaseRef.current !== "playing") acc = 0;
      const ctx = canvasRef.current?.getContext("2d");
      if (ctx) draw(ctx, s.player, ghostRef.current ? s.ghost : null);
      if (++hudTick % 6 === 0)
        setHud({ frames: s.frames, deaths: s.deaths, progress: s.player.maxProgress, aiProgress: s.ghost.maxProgress });
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [lv, aiActions, level.id]);

  const touch = (code: string, down: boolean) => {
    if (down) {
      input.current.down(code);
      if (phaseRef.current === "ready") setPhase("playing");
    } else input.current.up(code);
  };
  const record = best.get(level.id);

  return (
    <section className="player play" aria-label={`Tự chơi màn ${level.id}`}>
      <div className="screen-col">
        <div className="screen">
          <canvas ref={canvasRef} width={256} height={240} aria-label="Màn hình game, điều khiển bằng bàn phím" />
          {phase === "ready" && (
            <div className="screen-overlay">
              <span>Bấm → hoặc Space để bắt đầu</span>
            </div>
          )}
          {phase === "done" && result && (
            <div className="screen-overlay result-card">
              <span>{raceResult(result.frames, aiFrames)}</span>
              <small>
                Bạn {formatTime(result.frames)}, chết {result.deaths} lần · AI {formatTime(aiFrames)}
                {result.record ? " · Kỷ lục mới!" : ""}
              </small>
            </div>
          )}
        </div>
        <div className="touch" aria-label="Nút điều khiển cảm ứng">
          {TOUCH.map((t) => (
            <button
              key={t.code}
              className="touch-btn"
              aria-label={t.name}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                touch(t.code, true);
              }}
              onPointerUp={() => touch(t.code, false)}
              onPointerCancel={() => touch(t.code, false)}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div className="transport">
          <button className="btn btn-primary" onClick={reset}>
            Chơi lại (R)
          </button>
          <label className="ghost-toggle">
            <input type="checkbox" checked={showGhost} onChange={(e) => setShowGhost(e.target.checked)} /> Hiện bóng ma AI
          </label>
        </div>
      </div>

      <aside className="mind race" aria-label="Đua với AI">
        <h3>Đua với AI</h3>
        <div className="race-row">
          <span className="race-name">Bạn</span>
          <span className="bar you">
            <span style={{ width: `${(hud.progress * 100).toFixed(1)}%` }} />
          </span>
        </div>
        <div className="race-row">
          <span className="race-name">AI</span>
          <span className="bar ai">
            <span style={{ width: `${(hud.aiProgress * 100).toFixed(1)}%` }} />
          </span>
        </div>
        <dl className="stats">
          <div>
            <dt>Thời gian</dt>
            <dd>{formatTime(hud.frames)}</dd>
          </div>
          <div>
            <dt>Số lần chết</dt>
            <dd>{hud.deaths}</dd>
          </div>
          <div>
            <dt>AI về đích</dt>
            <dd>{formatTime(aiFrames)}</dd>
          </div>
        </dl>
        <p className="note">Kỷ lục của bạn ở màn này: {record === null ? "chưa có" : formatTime(record)}</p>
        <div className="keys-help">
          <p>
            <kbd>←</kbd> <kbd>→</kbd> đi · <kbd>Space</kbd> nhảy (giữ lâu nhảy cao) · <kbd>Shift</kbd> chạy · <kbd>R</kbd> chơi lại
          </p>
          <p className="note">Bóng ma vàng mờ là đường AI đã chơi. Chết thì hồi sinh ở đầu màn, đồng hồ vẫn chạy.</p>
        </div>
      </aside>
    </section>
  );
}
