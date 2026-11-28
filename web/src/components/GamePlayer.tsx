import { useCallback, useEffect, useRef, useState } from "react";
import { fetchRecording, liveLostMessage, openLive } from "../api";
import { ACTION_BUTTONS, FRAME_SKIP } from "../game/actions";
import { sound } from "../game/audio";
import { Game } from "../game/engine";
import { Fx } from "../game/fx";
import { loadLevel } from "../game/levels";
import { reducedMotion, startLoop } from "../game/loop";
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

const VALUE_HISTORY = 150;

const END_TEXT: Record<EndReason, string> = {
  flag: "HopBot chạm cờ. Qua màn!",
  dead: "HopBot hỏng mất rồi.",
  stalled: "HopBot đứng yên quá lâu.",
  time: "Hết giờ.",
  stopped: "Đã dừng.",
};

/** Watch the AI: the browser replays the AI's actions in its own engine (identical to the Python one) and draws them. */
export function GamePlayer({ stage, mode, onLiveLost }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stopRef = useRef<(() => void) | null>(null);
  const [status, setStatus] = useState<Status>("idle");
  const [step, setStep] = useState<StepData | null>(null);
  const [values, setValues] = useState<number[]>([]);
  const [reason, setReason] = useState<EndReason | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [recording, setRecording] = useState<Recording | null>(null);

  const sim = useRef({ game: new Game(loadLevel(stage.id)), fx: new Fx(reducedMotion()) });
  const run = useRef({ playing: false, k: 0, queue: [] as StepData[], cur: null as StepData | null, used: 0, liveEnded: false as LiveEnd | false });

  const show = useCallback((s: StepData) => {
    setStep(s);
    setValues((v) => [...v.slice(-(VALUE_HISTORY - 1)), s.value]);
  }, []);

  const finish = useCallback((r: EndReason) => {
    run.current.playing = false;
    setReason(r);
    setStatus("ended");
  }, []);

  useEffect(() => {
    if (mode !== "static") return;
    fetchRecording(stage).then(setRecording, (e) => setError(String(e.message ?? e)));
  }, [mode, stage]);

  // One simulation frame (60 Hz). Static: next recorded action; live: next action from the server queue.
  const tick = useCallback(() => {
    const { game, fx } = sim.current;
    const r = run.current;
    if (r.playing && !game.done) {
      if (!r.cur || r.used >= FRAME_SKIP) {
        const next = mode === "static" ? recording?.steps[Math.floor(r.k / FRAME_SKIP)] : r.queue.shift();
        if (next) {
          r.cur = next;
          r.used = 0;
          show(next);
        } else if (mode === "static" || r.liveEnded) {
          finish(mode === "static" ? "time" : (r.liveEnded as LiveEnd).reason);
        } else r.cur = null; // live: waiting for the server
      }
      if (r.cur && r.used < FRAME_SKIP) {
        game.tick(ACTION_BUTTONS[r.cur.action]);
        r.used++;
        r.k++;
      }
      if (game.done) finish(game.won ? "flag" : "dead");
    }
    fx.update(game);
    if (r.playing || game.done) fx.events.forEach((e) => sound.play(e));
  }, [mode, recording, show, finish]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    return startLoop(canvas, tick, () => sim.current);
  }, [tick]);

  useEffect(() => () => {
    stopRef.current?.();
    sound.stopMusic();
  }, []);

  function play() {
    const lv = loadLevel(stage.id);
    sound.unlock();
    sound.startMusic(lv.world);
    sim.current.game = new Game(lv);
    sim.current.fx.snap(sim.current.game);
    run.current = { playing: true, k: 0, queue: [], cur: null, used: 0, liveEnded: false };
    setStep(null);
    setValues([]);
    setReason(null);
    setError(null);
    setStatus("playing");
    if (mode === "static") return;
    stopRef.current = openLive(stage.id, {
      onStep: (m) => run.current.queue.push(m),
      onEnd: (m) => {
        run.current.liveEnded = m;
        stopRef.current = null;
      },
      onError: (msg) => {
        run.current.playing = false;
        setError(msg);
        setStatus("idle");
        stopRef.current = null;
        onLiveLost().then((switched) => setError(liveLostMessage(msg, switched)));
      },
    });
  }

  function stop() {
    stopRef.current?.();
    stopRef.current = null;
    finish("stopped");
  }

  const flag = reason === "flag";

  return (
    <section className="player" aria-label={`Màn ${stage.id}`}>
      <div className="screen-col">
        <div className="screen">
          <canvas ref={canvasRef} aria-label="Màn hình game" />
          {status === "idle" && (
            <div className="screen-overlay title-card">
              <span className="title-id">{stage.id}</span>
              <span>{stage.name}</span>
            </div>
          )}
          {status === "ended" && flag && <div className="banner win-banner">Qua màn!</div>}
        </div>
        <div className="transport">
          {status === "playing" ? (
            <button className="btn" onClick={stop}>
              Dừng
            </button>
          ) : (
            <button className="btn btn-primary" onClick={play} disabled={mode === "static" && !recording}>
              {status === "ended" ? "Xem lại" : "Xem AI chơi"}
            </button>
          )}
          {status === "ended" && reason && <span className={flag ? "result win" : "result"}>{END_TEXT[reason]}</span>}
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
            <dd>{step?.flag_get ? "Đã chạm" : "Chưa"}</dd>
          </div>
        </dl>
      </aside>
    </section>
  );
}
