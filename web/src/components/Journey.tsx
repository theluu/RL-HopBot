import { useEffect, useState } from "react";
import { clipCaption, fetchJourney, linePath, nearest, type Journey as J } from "../journey";
import type { Level } from "../types";
import { ClipView } from "./ClipView";

const W = 640;
const H = 180;
const SW = 150;
const SH = 46;

function MainChart({ j }: { j: J }) {
  const [hover, setHover] = useState<[number, number] | null>(null);
  const total = 8;
  const xs = [0, 30, 60, 90, 120].filter((m) => m <= j.minutes + 1);
  function move(e: React.PointerEvent<SVGRectElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    const minute = ((e.clientX - r.left) / r.width) * j.minutes;
    setHover(nearest(j.greedy, minute) ?? null);
  }
  return (
    <figure className="journey-main">
      <figcaption>Số màn HopBot qua được khi chơi thật (đo 10 phút một lần)</figcaption>
      <div className="chart-wrap">
        <svg viewBox={`-28 -8 ${W + 40} ${H + 30}`} role="img" aria-label="Số màn qua được theo thời gian train">
          {[0, 2, 4, 6, 8].map((v) => (
            <g key={v}>
              <line x1={0} x2={W} y1={H - (v / total) * H} y2={H - (v / total) * H} className="grid" />
              <text x={-8} y={H - (v / total) * H + 4} className="tick" textAnchor="end">{v}</text>
            </g>
          ))}
          {xs.map((m) => (
            <text key={m} x={(m / j.minutes) * W} y={H + 20} className="tick" textAnchor="middle">
              {m} phút
            </text>
          ))}
          <path d={linePath(j.greedy, j.minutes, total, W, H, true)} className="line" />
          {j.greedy.map(([m, v]) => (
            <circle key={m} cx={(m / j.minutes) * W} cy={H - (v / total) * H} r={4} className="dot" />
          ))}
          {hover && (
            <line x1={(hover[0] / j.minutes) * W} x2={(hover[0] / j.minutes) * W} y1={0} y2={H} className="cross" />
          )}
          <rect x={0} y={0} width={W} height={H} fill="transparent" onPointerMove={move} onPointerLeave={() => setHover(null)} />
        </svg>
        {hover && (
          <div className="tip" style={{ left: `${(hover[0] / j.minutes) * 100}%` }}>
            Phút {Math.round(hover[0])}: <strong>{hover[1]}/{total}</strong> màn
          </div>
        )}
      </div>
    </figure>
  );
}

function Spark({ id, name, pts, unlock, minutes }: { id: string; name: string; pts: [number, number][]; unlock: number; minutes: number }) {
  const last = pts.at(-1)?.[1] ?? 0;
  return (
    <li className="spark">
      <div className="spark-head">
        <strong>{id}</strong> {name}
      </div>
      <svg viewBox={`0 0 ${SW} ${SH}`} preserveAspectRatio="none" aria-hidden="true">
        <rect x={0} y={0} width={(unlock / minutes) * SW} height={SH} className="locked" />
        <path d={linePath(pts, minutes, 1, SW, SH)} className="line" />
      </svg>
      <div className="spark-foot">
        Mở ở phút {Math.round(unlock)} · cuối: {Math.round(last * 100)}%
      </div>
    </li>
  );
}

export function Journey({ levels }: { levels: Level[] }) {
  const [j, setJ] = useState<J | null>(null);
  useEffect(() => {
    fetchJourney().then(setJ);
  }, []);
  if (!j) return null;
  const name = (id: string) => levels.find((l) => l.id === id)?.name ?? "";
  const ids = Object.keys(j.levels).sort();
  return (
    <section className="journey">
      <h2>Hành trình học</h2>
      <p className="lede">
        {Math.round(j.minutes)} phút train trên CPU của một chiếc laptop. Ban đầu HopBot bấm nút lung tung; màn sau chỉ mở
        khi các màn trước đã qua thường xuyên.
      </p>
      <MainChart j={j} />
      <h3>Tỉ lệ chạm cờ trong lúc học, từng màn</h3>
      <p className="note">Vùng xám: màn chưa mở. Trong lúc học HopBot còn thử ngẫu nhiên nên tỉ lệ thấp hơn khi chơi thật.</p>
      <ul className="sparks">
        {ids.map((id) => (
          <Spark key={id} id={id} name={name(id)} pts={j.levels[id]} unlock={j.unlock[id]} minutes={j.minutes} />
        ))}
      </ul>
      {j.clips.length > 0 && (
        <>
          <h3>Cùng màn {j.clips[0].level}, ở các thời điểm khác nhau</h3>
          <div className="clips">
            {j.clips.map((c) => (
              <figure key={c.minute}>
                <ClipView level={c.level} actions={c.actions} label={clipCaption(c)} />
                <figcaption className={c.reason === "flag" ? "win" : ""}>{clipCaption(c)}</figcaption>
              </figure>
            ))}
          </div>
        </>
      )}
      <details className="table-view">
        <summary>Xem dạng bảng</summary>
        <table>
          <thead>
            <tr>
              <th>Phút</th>
              <th>Số màn qua được</th>
            </tr>
          </thead>
          <tbody>
            {j.greedy.map(([m, v]) => (
              <tr key={m}>
                <td>{Math.round(m)}</td>
                <td>{v}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </section>
  );
}
