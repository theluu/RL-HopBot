import { useEffect, useMemo, useRef, useState } from "react";
import { ACTION_BUTTONS } from "../game/actions";
import { sound } from "../game/audio";
import aiRuns from "../game/ai-runs.json";
import { Game } from "../game/engine";
import { Fx } from "../game/fx";
import { KeyInput } from "../game/input";
import { loadLevel } from "../game/levels";
import { reducedMotion, startLoop } from "../game/loop";
import { aiFinishFrame, bestTimes, formatTime, raceResult } from "../game/race";
import type { Level as LevelInfo } from "../types";

const RUNS = aiRuns as Record<string, number[]>;
const RESPAWN_FRAMES = 40;
const COUNTDOWN_FRAMES = 150; // 3-2-1-GO at 60 fps (50 frames each)
const best = bestTimes(localStorage);

type Phase = "ready" | "countdown" | "playing" | "done";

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
  const [hud, setHud] = useState({ frames: 0, deaths: 0, coins: 0, progress: 0, aiProgress: 0, count: 3 });
  const [result, setResult] = useState<{ frames: number; deaths: number; record: boolean } | null>(null);
  const fresh = () => {
    const game = new Game(lv);
    const fx = new Fx(reducedMotion());
    fx.snap(game);
    return { game, ghost: new Game(lv), fx, frames: 0, deaths: 0, deadFor: 0, countdown: 0 };
  };
  const sim = useRef(fresh());
  const phaseRef = useRef<Phase>("ready");
  phaseRef.current = phase;
  const ghostOn = useRef(showGhost);
  ghostOn.current = showGhost;

  function reset() {
    sim.current = fresh();
    input.current.releaseAll();
    setResult(null);
    setHud({ frames: 0, deaths: 0, coins: 0, progress: 0, aiProgress: 0, count: 3 });
    setPhase("ready");
  }

  function begin() {
    if (phaseRef.current !== "ready") return;
    sound.unlock();
    sound.startMusic(lv.world);
    sim.current.countdown = COUNTDOWN_FRAMES;
    setPhase("countdown");
  }

  useEffect(reset, [lv]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => sound.stopMusic(), []);

  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      if (e.code === "KeyR") return reset();
      if (e.code === "Escape") return reset();
      if (input.current.down(e.code)) {
        e.preventDefault();
        begin();
      } else if (e.code === "Enter") begin();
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

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let hudTick = 0;
    const tick = () => {
      const s = sim.current;
      const ph = phaseRef.current;
      if (ph === "countdown") {
        if (s.countdown % 50 === 0) sound.play(s.countdown > 0 ? "beep" : "go");
        s.countdown--;
        if (s.countdown <= 0) {
          sound.play("go");
          setPhase("playing");
        }
      } else if (ph === "playing") {
        s.frames++;
        const k = s.ghost.frame;
        if (!s.ghost.done && Math.floor(k / 4) < aiActions.length) s.ghost.tick(ACTION_BUTTONS[aiActions[Math.floor(k / 4)]]);
        if (s.game.dead) {
          if (++s.deadFor >= RESPAWN_FRAMES) {
            s.game = new Game(lv);
            s.fx.snap(s.game);
            s.deadFor = 0;
          }
        } else {
          s.game.tick(input.current.buttons());
          if (s.game.dead) s.deaths++;
          if (s.game.won) {
            const record = best.offer(level.id, s.frames);
            setResult({ frames: s.frames, deaths: s.deaths, record });
            setPhase("done");
          }
        }
      }
      s.fx.update(s.game);
      s.fx.events.forEach((e) => sound.play(e));
      if (++hudTick % 4 === 0)
        setHud({ frames: s.frames, deaths: s.deaths, coins: s.game.coins, progress: s.game.maxProgress, aiProgress: s.ghost.maxProgress,
          count: Math.ceil(s.countdown / 50) });
    };
    return startLoop(canvas, tick, () => ({ game: sim.current.game, fx: sim.current.fx, ghost: ghostOn.current ? sim.current.ghost : null }));
  }, [lv, aiActions, level.id]);

  const touch = (code: string, down: boolean) => {
    if (down) {
      input.current.down(code);
      begin();
    } else input.current.up(code);
  };
  const record = best.get(level.id);
  const youWin = result && result.frames < aiFrames - 5;

  return (
    <section className="player play" aria-label={`Tự chơi màn ${level.id}`}>
      <div className="screen-col">
        <div className="screen">
          <canvas ref={canvasRef} aria-label="Màn hình game, điều khiển bằng bàn phím" />
          {(phase === "playing" || phase === "countdown") && (
            <div className="hud" aria-hidden="true">
              <span>⏱ {formatTime(hud.frames)}</span>
              <span>● {hud.coins}</span>
              <span>✕ {hud.deaths}</span>
            </div>
          )}
          {phase === "ready" && (
            <div className="screen-overlay title-card">
              <span className="title-id">{level.id}</span>
              <span>{level.name}</span>
              <small>Bấm → hoặc Space để bắt đầu</small>
            </div>
          )}
          {phase === "countdown" && (
            <div className="countdown" key={hud.count}>
              {hud.count > 0 ? hud.count : "Chạy!"}
            </div>
          )}
          {phase === "done" && result && (
            <div className={`screen-overlay result-card ${youWin ? "you-win" : ""}`}>
              <span className="banner-text">{raceResult(result.frames, aiFrames)}</span>
              <small>
                Bạn {formatTime(result.frames)}, chết {result.deaths} lần · AI {formatTime(aiFrames)}
              </small>
              {result.record && <small className="record">Kỷ lục mới!</small>}
              <small>Bấm R để chơi lại</small>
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
          {phase === "ready" ? (
            <button className="btn btn-primary" onClick={begin}>
              Bắt đầu
            </button>
          ) : (
            <button className="btn btn-primary" onClick={reset}>
              Chơi lại (R)
            </button>
          )}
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
          <p className="note">Bóng ma vàng là đường AI đã chơi; khi nó chạy khuất, mũi tên ở mép màn hình chỉ chỗ nó đang ở.</p>
        </div>
      </aside>
    </section>
  );
}
