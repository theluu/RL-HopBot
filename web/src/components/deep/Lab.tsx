import { useEffect, useRef, useState } from "react";
import { ACTIONS } from "../../api";
import { ACTION_BUTTONS, FRAME_SKIP } from "../../game/actions";
import { Game } from "../../game/engine";
import { Fx } from "../../game/fx";
import { LEVEL_IDS, loadLevel } from "../../game/levels";
import { reducedMotion, startLoop } from "../../game/loop";
import { Network, type Forward } from "../../game/nn";
import { CHANNEL_NAMES, COLS, ROWS, VEC_NAMES, observe, type Observation } from "../../game/observe";
import { HeatMap } from "./HeatMap";

let netPromise: Promise<Network> | null = null;
export const getNetwork = () => (netPromise ??= Network.load());

interface Snap {
  obs: Observation;
  out: Forward;
  action: number;
  step: number;
}

/** The real trained network running in the browser: it plays a level and every panel shows its numbers live. */
export function Lab({ show }: { show: ("view" | "net")[] }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [levelId, setLevelId] = useState("1-1");
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [snap, setSnap] = useState<Snap | null>(null);
  const [net, setNet] = useState<Network | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const st = useRef({ game: new Game(loadLevel("1-1")), fx: new Fx(reducedMotion()), k: 0, step: 0, action: 0, acc: 0 });
  const ctl = useRef({ playing, speed, net, once: false });
  ctl.current = { ...ctl.current, playing, speed, net };

  useEffect(() => {
    getNetwork().then(setNet, (e) => setErr(String(e)));
  }, []);

  function restart(id = levelId) {
    const lv = loadLevel(id);
    st.current = { game: new Game(lv), fx: new Fx(reducedMotion()), k: 0, step: 0, action: 0, acc: 0 };
    st.current.fx.snap(st.current.game);
    setSnap(null);
  }

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const tick = () => {
      const s = st.current;
      const c = ctl.current;
      if (c.net && (c.playing || c.once || s.k % FRAME_SKIP !== 0) && !s.game.done) {
        s.acc += c.speed;
        while (s.acc >= 1 && !s.game.done) {
          s.acc -= 1;
          if (s.k % FRAME_SKIP === 0) {
            const lv = s.game.level;
            const obs = observe(s.game, s.step, lv.timeLimit);
            const out = c.net.forward(obs.grid, obs.vec);
            let a = 0;
            out.logits.forEach((v, i) => v > out.logits[a] && (a = i));
            s.action = a;
            setSnap({ obs, out, action: a, step: s.step });
            s.step++;
            if (c.once) {
              c.once = false;
              c.playing = false;
            }
          }
          s.game.tick(ACTION_BUTTONS[s.action]);
          s.k++;
        }
        if (s.game.done) setPlaying(false);
      }
      s.fx.update(s.game);
    };
    return startLoop(canvas, tick, () => st.current);
  }, []);

  const pick = (id: string) => {
    setLevelId(id);
    setPlaying(false);
    restart(id);
  };
  const out = snap?.out;
  const g = st.current.game;

  return (
    <div className="lab">
      <div className="lab-controls">
        <label>
          Màn{" "}
          <select value={levelId} onChange={(e) => pick(e.target.value)}>
            {LEVEL_IDS.map((id) => (
              <option key={id}>{id}</option>
            ))}
          </select>
        </label>
        <button className="btn btn-primary" disabled={!net} onClick={() => (g.done ? (restart(), setPlaying(true)) : setPlaying(!playing))}>
          {!net ? "Đang tải model…" : playing ? "Tạm dừng" : g.done ? "Chơi lại" : "Cho AI chơi"}
        </button>
        <button className="btn" disabled={!net || playing} onClick={() => (ctl.current.once = true)}>
          Bước tiếp
        </button>
        <label>
          Tốc độ{" "}
          <select value={speed} onChange={(e) => setSpeed(Number(e.target.value))}>
            <option value={1}>1×</option>
            <option value={0.5}>0,5×</option>
            <option value={0.2}>0,2×</option>
          </select>
        </label>
        {snap && <span className="lab-step">Bước {snap.step} · chọn: <strong>{ACTIONS[snap.action].label}</strong></span>}
      </div>
      {err && <p className="error">Không tải được model: {err}</p>}
      <div className="lab-grid">
        <div className="screen lab-screen">
          <canvas ref={canvasRef} aria-label="Model thật đang chơi trong trình duyệt" />
        </div>
        {show.includes("view") && (
          <div className="lab-panel">
            <h4>Đầu vào: 7 lớp lưới 24×40 (mỗi ô 8 px)</h4>
            <div className="maps">
              {CHANNEL_NAMES.map((n, i) => (
                <HeatMap key={n} data={snap?.obs.grid ?? new Float32Array(7 * ROWS * COLS)} offset={i * ROWS * COLS} w={COLS} h={ROWS} max={1} label={n} scale={3} />
              ))}
            </div>
            <h4>Và 6 con số</h4>
            <ul className="vec">
              {VEC_NAMES.map((n, i) => {
                const v = snap?.obs.vec[i] ?? 0;
                return (
                  <li key={n}>
                    <span>{n}</span>
                    <span className="vbar">
                      <span style={{ left: v < 0 ? `${50 + v * 50}%` : "50%", width: `${Math.abs(v) * 50}%` }} />
                    </span>
                    <span className="num">{v.toFixed(2)}</span>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>
      {show.includes("net") && (
        <div className="lab-net">
          <div>
            <h4>Lớp tích chập 1: 16 bản đồ 11×19</h4>
            <p className="note">Mỗi bản đồ là một bộ lọc quét khắp lưới. Ô đậm: chỗ bộ lọc "nhận ra" mẫu nó đã học (mép hố, gai, quái…).</p>
            <div className="maps">
              {Array.from({ length: 16 }, (_, i) => (
                <HeatMap key={i} data={out?.conv1 ?? new Float32Array(16 * 209)} offset={i * 209} w={19} h={11} scale={5} />
              ))}
            </div>
          </div>
          <div>
            <h4>Lớp tích chập 2: 32 bản đồ 5×9</h4>
            <p className="note">Ghép các mẫu của lớp 1 thành mẫu lớn hơn, ví dụ "hố phía trước + đang chạy nhanh".</p>
            <div className="maps">
              {Array.from({ length: 32 }, (_, i) => (
                <HeatMap key={i} data={out?.conv2 ?? new Float32Array(32 * 45)} offset={i * 45} w={9} h={5} scale={7} />
              ))}
            </div>
          </div>
          <div>
            <h4>Lớp ẩn: 256 nơ-ron</h4>
            <HeatMap data={out?.hidden ?? new Float32Array(256)} w={32} h={8} scale={9} />
            <h4>Đầu ra</h4>
            <ol className="policy">
              {ACTIONS.map((a, i) => {
                const p = out?.probs[i] ?? 0;
                return (
                  <li key={a.name} className={snap?.action === i ? "best" : ""}>
                    <span className="policy-name">{a.label}</span>
                    <span className="bar">
                      <span style={{ width: `${(p * 100).toFixed(1)}%` }} />
                    </span>
                    <span className="pct">{(p * 100).toFixed(0)}%</span>
                  </li>
                );
              })}
            </ol>
            <p className="note">
              Critic (giá trị): <strong>{out ? out.value.toFixed(2) : "–"}</strong>: mạng đoán tổng phần thưởng (đã nhân 0,1) còn nhận được từ đây.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

/** The 16 learned 4×4 filters of the first layer, one row per input channel. */
export function Filters() {
  const [w, setW] = useState<Float32Array | null>(null);
  useEffect(() => {
    getNetwork().then((n) => setW(n.weight("conv.0.weight")));
  }, []);
  if (!w) return <p className="note">Đang tải trọng số…</p>;
  let max = 0;
  w.forEach((v) => (max = Math.max(max, Math.abs(v))));
  return (
    <div className="filters" role="img" aria-label="16 bộ lọc của lớp tích chập 1">
      <div className="filters-head">
        <span />
        {Array.from({ length: 16 }, (_, o) => (
          <span key={o}>#{o + 1}</span>
        ))}
      </div>
      {CHANNEL_NAMES.map((n, c) => (
        <div className="filters-row" key={n}>
          <span className="filters-name">{n}</span>
          {Array.from({ length: 16 }, (_, o) => (
            <HeatMap key={o} data={w} offset={(o * 7 + c) * 16} w={4} h={4} mode="div" max={max} scale={9} />
          ))}
        </div>
      ))}
    </div>
  );
}
