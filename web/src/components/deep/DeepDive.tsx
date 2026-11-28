import { useEffect, useState, type ReactNode } from "react";
import { fetchJourney, linePath, type Journey } from "../../journey";
import { LEVEL_IDS, levelText } from "../../game/levels";
import { LAYERS } from "../../game/nn";
import { Pipeline } from "../Pipeline";
import { Filters, Lab } from "./Lab";

interface Story {
  commits: [string, string, string][];
  hardware: { cpu: string; physical_cores: string; logical_cores: string; memory_gb: number; os: string; python: string; torch: string; numpy: string;
    measured: { cpu_total_pct: number; python_pct: number; load_avg: number; sps: number } };
  train: { progress: [number, number, number][]; unlocks: [number, string][]; greedy: [number, number][]; total_steps: number } | null;
  eval: { level: string; passes: number; runs: number; canonical_pass: boolean; max_stall: number; flips_per_40: number; steps: number }[];
  params: number;
}

const vn = (n: number, d = 0) => n.toLocaleString("vi-VN", { maximumFractionDigits: d, minimumFractionDigits: d });

function Chart({ pts, xMax, yMax, yLabel, xLabel = "phút", steps = false }: { pts: [number, number][]; xMax: number; yMax: number; yLabel: string; xLabel?: string; steps?: boolean }) {
  const W = 520, H = 150;
  const ticks = [0, 0.25, 0.5, 0.75, 1];
  return (
    <figure className="dchart">
      <figcaption>{yLabel}</figcaption>
      <svg viewBox={`-44 -8 ${W + 56} ${H + 30}`} role="img" aria-label={yLabel}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={0} x2={W} y1={H - t * H} y2={H - t * H} className="grid" />
            <text x={-6} y={H - t * H + 4} className="tick" textAnchor="end">{vn(yMax * t, yMax * t < 10 && t ? 1 : 0)}</text>
          </g>
        ))}
        {ticks.map((t) => (
          <text key={"x" + t} x={t * W} y={H + 18} className="tick" textAnchor="middle">{vn(xMax * t, xMax < 10 ? 1 : 0)} {t === 1 ? xLabel : ""}</text>
        ))}
        <path d={linePath(pts, xMax, yMax, W, H, steps)} className="line" />
      </svg>
    </figure>
  );
}

function Formula({ children }: { children: ReactNode }) {
  return <div className="formula">{children}</div>;
}

// ---------------------------------------------------------------- chapters
function Overview() {
  return (
    <>
      <p className="lede">
        Project có ba phần. <strong>Game</strong> HopBot viết bằng Python, chạy không cần màn hình. <strong>Bộ học</strong> PPO cho 16 bản game chơi song
        song, ghi lại kết quả và chỉnh mạng nơ-ron trong 2 giờ trên CPU. <strong>Trang web</strong> này nạp đúng bộ trọng số đã học để xem, tự chơi,
        và mổ xẻ từng lớp.
      </p>
      <Pipeline />
      <ol className="flow">
        <li><code>levels/*.txt</code>: 8 bản đồ vẽ bằng ký tự.</li>
        <li><code>hopbot/engine.py</code>: luật chơi, 60 khung hình/giây, toàn số nguyên.</li>
        <li><code>hopbot/env.py</code>: biến game thành bài toán RL: quan sát, hành động, phần thưởng.</li>
        <li><code>hopbot/ppo.py</code>: train 2 giờ → <code>trained_models/hopbot.pt</code> (378.936 trọng số).</li>
        <li><code>scripts/export_deepdive.py</code>: xuất trọng số ra <code>model.bin</code> cho trình duyệt.</li>
        <li><code>web/src/game/*.ts</code>: bản TypeScript của engine, quan sát và mạng; có test bắt khớp Python từng bước.</li>
      </ol>
    </>
  );
}

const PHASES: [RegExp, string][] = [
  [/design|plan/i, "Thiết kế"], [/engine|level|solver|renderer|env/i, "Game"], [/PPO|train|stall/i, "Học"],
  [/review|fix/i, "Sửa sau review"], [/./, "Web và trình diễn"],
];

function Journey1({ story }: { story: Story }) {
  return (
    <>
      <p className="lede">Mỗi dòng là một commit thật trong git, theo thứ tự thời gian. Mỗi phần đều có test viết trước code.</p>
      <ol className="timeline">
        {story.commits.map(([h, t, s]) => (
          <li key={h}>
            <span className="tl-time">{t.slice(11)}</span>
            <span className="tl-phase">{PHASES.find(([r]) => r.test(s))![1]}</span>
            <span className="tl-msg"><code>{h}</code> {s}</span>
          </li>
        ))}
      </ol>
      <h3>Những lần đổi hướng quan trọng</h3>
      <ul className="lessons">
        <li><strong>Mario → HopBot.</strong> Train game NES trên CPU mất vài tuần và không chắc qua hết màn; game tự viết chạy nhanh hơn hàng chục lần và chỉnh được độ khó.</li>
        <li><strong>AI học cách… đứng yên.</strong> Lần thử đầu, chết bị phạt −25 còn đứng yên chỉ mất −0,01/bước, nên AI chọn đứng im. Sửa: đứng 80 bước không tiến = thua (−10), chết giảm còn −10. Từ đó AI chịu tiến lên.</li>
        <li><strong>Tăng tốc 700 → 1.650 bước/giây.</strong> Mạng nhỏ hơn, 16 game song song, dùng 2 luồng CPU khi chơi và 6 luồng khi học.</li>
        <li><strong>Màn 2-2 không thể qua.</strong> Bộ giải phát hiện quái đi vào đường hầm 1 ô (không nhảy được). Thêm một viên gạch để quái quay đầu.</li>
        <li><strong>Review độc lập</strong> tìm ra: train tiếp mất trạng thái optimizer, "Hành trình học" không tái tạo được. Cả hai đã sửa kèm test.</li>
        <li><strong>Bỏ video.</strong> Engine TypeScript khớp Python 100%, nên trang web chỉ cần chuỗi nút AI bấm rồi tự vẽ: sắc nét hơn, nhẹ từ 2,3 MB xuống 0,7 MB.</li>
      </ul>
    </>
  );
}

function Hardware({ story }: { story: Story }) {
  const h = story.hardware;
  const tr = story.train;
  return (
    <>
      <dl className="hw">
        <div><dt>CPU</dt><dd>{h.cpu}</dd></div>
        <div><dt>Nhân / luồng</dt><dd>{h.physical_cores} nhân / {h.logical_cores} luồng</dd></div>
        <div><dt>RAM</dt><dd>{h.memory_gb} GB</dd></div>
        <div><dt>GPU dùng để train</dt><dd>Không có</dd></div>
        <div><dt>Hệ điều hành</dt><dd>{h.os}</dd></div>
        <div><dt>Phần mềm</dt><dd>Python {h.python} · PyTorch {h.torch} (CPU) · NumPy {h.numpy}</dd></div>
      </dl>
      <h3>Các tiến trình khi train</h3>
      <svg className="procs" viewBox="0 0 640 210" role="img" aria-label="1 tiến trình học và 16 tiến trình game">
        <rect x={220} y={10} width={200} height={62} rx={10} className="pbox accent" />
        <text x={320} y={36} textAnchor="middle" className="ptitle">Tiến trình chính</text>
        <text x={320} y={56} textAnchor="middle" className="psub">mạng nơ-ron + PPO (PyTorch)</text>
        {Array.from({ length: 16 }, (_, i) => (
          <g key={i}>
            <rect x={8 + i * 39.5} y={150} width={34} height={40} rx={6} className="pbox" />
            <text x={25 + i * 39.5} y={175} textAnchor="middle" className="psub">G{i + 1}</text>
            <line x1={320} y1={72} x2={25 + i * 39.5} y2={150} className="pline thin" />
          </g>
        ))}
        <text x={320} y={112} textAnchor="middle" className="plabel">gửi nút bấm ↓ · nhận quan sát + phần thưởng ↑ (bộ nhớ chung)</text>
      </svg>
      <ul className="lessons">
        <li><strong>Lúc chơi</strong> (thu dữ liệu): 16 tiến trình game chạy trên các nhân; tiến trình chính chỉ dùng <strong>2 luồng</strong> để tính 16 quyết định một lúc.</li>
        <li><strong>Lúc học</strong> (cập nhật PPO): các game nghỉ, PyTorch dùng <strong>6 luồng</strong> để tính đạo hàm.</li>
        <li>Đo khi đang train: cả máy bận khoảng <strong>{h.measured.cpu_total_pct}%</strong>, các tiến trình Python khoảng <strong>{h.measured.python_pct}%</strong> (trên tối đa 1200%), load ≈ {h.measured.load_avg}, không bị hạ xung vì nóng. 6 nhân thật gần như đã dùng hết.</li>
      </ul>
      <table className="dtable">
        <thead><tr><th>Đo đạc</th><th>Tốc độ</th></tr></thead>
        <tbody>
          <tr><td>Engine thuần, 1 nhân</td><td>≈ 8.900 bước/giây</td></tr>
          <tr><td>Engine + tạo quan sát, 1 nhân</td><td>≈ 4.400 bước/giây</td></tr>
          <tr><td>16 game song song (chỉ chơi)</td><td>≈ 3.600 bước/giây</td></tr>
          <tr><td>Một lần cập nhật PPO (4.096 mẫu × 3 lượt)</td><td>≈ 1,3 giây</td></tr>
          <tr><td><strong>Cả vòng train</strong></td><td><strong>≈ {vn(h.measured.sps)} bước/giây</strong></td></tr>
        </tbody>
      </table>
      {tr && <Chart pts={tr.progress.map(([m, , s]) => [m, s] as [number, number])} xMax={120} yMax={2000} yLabel="Bước/giây trong suốt buổi train" />}
      <h3>Vì sao không cần GPU?</h3>
      <p>
        Mạng chỉ có 378.936 trọng số; mỗi quyết định tốn khoảng 1 triệu phép nhân. Phần chậm nhất là <em>chạy game</em> (Python), không phải mạng.
        GPU mạnh ở ma trận lớn, còn ở đây lô dữ liệu nhỏ và việc chuyển dữ liệu qua lại sẽ ăn hết lợi thế. Thêm nữa, Mac Intel không có CUDA,
        và PyTorch không hỗ trợ GPU Intel/AMD trên macOS.
      </p>
    </>
  );
}

function GameCh() {
  const sample = levelText("1-1").split("\n").filter((l) => !l.startsWith(";")).map((l) => l.slice(0, 64)).join("\n");
  return (
    <>
      <p className="lede">Không có game nào được tải về: luật chơi, 8 màn và hình vẽ đều viết trong project. Dữ liệu train là do AI tự chơi sinh ra.</p>
      <ul className="lessons">
        <li><strong>60 khung hình/giây, số nguyên.</strong> 1 ô = 16 px = 256 đơn vị. Không dùng số thực nên cùng chuỗi nút luôn ra cùng kết quả, ở Python cũng như TypeScript.</li>
        <li><strong>Vật lý:</strong> giữ nút nhảy thì trọng lực nhẹ (3) → nhảy cao ≈ 4 ô; nhả sớm trọng lực mạnh (11) → nhảy thấp. Rơi tối đa 96 đơn vị/khung, nhỏ hơn 1 ô nên không xuyên sàn.</li>
        <li><strong>Bộ giải tự động</strong> tìm đường chỉ bằng 7 nút của AI, chứng minh mỗi màn qua được từ 3 điểm xuất phát trước khi train.</li>
      </ul>
      <h3>Một màn trông thế nào (1-1, 64 cột đầu)</h3>
      <pre className="ascii">{sample}</pre>
      <p className="note"><code>#</code> đất · <code>B</code> gạch · <code>^</code> gai · <code>o</code> xu · <code>e</code> quái · <code>P</code> xuất phát · <code>F</code> cờ · <code>~</code> lửa · <code>s</code> lò xo · <code>=</code> sàn di chuyển · <code>v</code> gai trần</p>
    </>
  );
}

function SeeCh() {
  return (
    <>
      <p className="lede">
        Đây là <strong>model thật</strong>, nạp từ <code>model.bin</code>, đang tính ngay trong trình duyệt của bạn. Bấm "Cho AI chơi" hoặc "Bước tiếp" để xem
        nó nhận vào những gì ở mỗi bước (4 khung hình một lần).
      </p>
      <Lab show={["view"]} />
      <div className="two">
        <div>
          <h3>Hành động (7)</h3>
          <p>Đứng yên, Trái, Phải, Nhảy, Phải+Nhảy, Trái+Nhảy, Phải+Chạy+Nhảy. Mỗi lựa chọn được giữ 4 khung hình.</p>
          <h3>Khi nào một lượt chơi kết thúc</h3>
          <p>Chạm cờ, chết (hố, gai, lửa, chạm quái), đứng 80 bước không tiến, hoặc hết giờ.</p>
        </div>
        <div>
          <h3>Phần thưởng</h3>
          <table className="dtable">
            <tbody>
              <tr><td>Tiến về cờ</td><td>+100 cho cả quãng đường</td></tr>
              <tr><td>Ăn xu</td><td>+1</td></tr>
              <tr><td>Chạm cờ</td><td>+50</td></tr>
              <tr><td>Chết / đứng yên quá lâu</td><td>−10</td></tr>
              <tr><td>Mỗi bước</td><td>−0,01</td></tr>
              <tr><td>Đổi hướng trái↔phải</td><td>−0,05</td></tr>
            </tbody>
          </table>
          <p className="note">Khi học, mọi phần thưởng nhân 0,1 cho số nhỏ gọn.</p>
        </div>
      </div>
    </>
  );
}

function NetCh({ params }: { params: number }) {
  return (
    <>
      <p className="lede">Một mạng tích chập (CNN) nhỏ, hai "đầu": actor chọn hành động, critic chấm tình huống. Không có Transformer, không có bộ nhớ (LSTM).</p>
      <div className="arch">
        {[["Đầu vào", "7 × 24 × 40", "+ 6 số"], ...LAYERS.map((l) => [l.name, l.shape.join(" × "), l.detail])].map(([a, b, c], i) => (
          <div className="arch-box" key={i}>
            <strong>{a}</strong>
            <span className="arch-shape">{b}</span>
            <span className="note">{c}</span>
          </div>
        ))}
      </div>
      <table className="dtable">
        <thead><tr><th>Lớp</th><th>Số trọng số</th></tr></thead>
        <tbody>
          {LAYERS.map((l) => (<tr key={l.name}><td>{l.name}</td><td>{vn(l.params)}</td></tr>))}
          <tr><td><strong>Tổng</strong></td><td><strong>{vn(params)}</strong> (≈ 1,5 MB)</td></tr>
        </tbody>
      </table>
      <h3>Tích chập là gì?</h3>
      <p>
        Mỗi bộ lọc là một ô 4×4 (nhân 7 lớp đầu vào). Nó trượt khắp lưới, bước 2 ô một lần; ở mỗi vị trí nhân từng ô với trọng số rồi cộng lại.
        Chỗ nào khớp với "mẫu" của bộ lọc thì ra số lớn. ReLU giữ số dương, bỏ số âm. Lớp 2 làm điều tương tự trên kết quả lớp 1, nên nhận ra mẫu lớn hơn.
      </p>
      <h3>16 bộ lọc lớp 1 mà model đã học</h3>
      <p className="note">Xanh: trọng số dương (khuyến khích), đỏ: âm (kìm lại). Mỗi cột là một bộ lọc, mỗi hàng là phần của nó nhìn vào một lớp đầu vào.</p>
      <Filters />
      <h3>Xem mạng tính từng bước</h3>
      <Lab show={["net"]} />
    </>
  );
}

function gaeExample() {
  const r = [0.3, 0.3, 0.2, -1.0];
  const v = [2.0, 1.9, 1.7, 0.6, 0];
  const gamma = 0.99, lam = 0.95;
  const rows: { t: number; r: number; v: number; d: number; a: number }[] = [];
  let a = 0;
  for (let t = r.length - 1; t >= 0; t--) {
    const next = t === r.length - 1 ? 0 : v[t + 1];
    const d = r[t] + gamma * next - v[t];
    a = d + gamma * lam * a;
    rows.unshift({ t, r: r[t], v: v[t], d, a });
  }
  return rows;
}

function PpoCh({ total }: { total: number }) {
  const updates = Math.round(total / 4096);
  const clipPts = (sign: number) => {
    const pts: [number, number][] = [];
    for (let x = 0; x <= 2; x += 0.02) {
      const c = Math.min(Math.max(x, 0.8), 1.2);
      pts.push([x, Math.min(x * sign, c * sign) + 1.5]);
    }
    return pts;
  };
  return (
    <>
      <p className="lede">PPO (Proximal Policy Optimization) lặp đi lặp lại 4 việc. Trong buổi train này: khoảng {vn(updates)} vòng.</p>
      <ol className="steps">
        <li>
          <h4>Chơi và ghi lại</h4>
          <p>16 game × 256 bước = <strong>4.096 mẫu</strong>. Mỗi mẫu: quan sát, nút đã bấm, xác suất lúc đó, giá trị critic đoán, phần thưởng, có kết thúc không. Lúc học AI <em>bốc thăm</em> theo xác suất để còn thử cái mới.</p>
        </li>
        <li>
          <h4>Tính "lợi thế" (GAE)</h4>
          <p>Kết quả thật tốt hơn hay tệ hơn điều critic đã đoán?</p>
          <Formula>δₜ = rₜ + γ·V(sₜ₊₁) − V(sₜ) &nbsp;&nbsp; Aₜ = δₜ + γλ·Aₜ₊₁ &nbsp;&nbsp; (γ = 0,99, λ = 0,95)</Formula>
          <table className="dtable">
            <thead><tr><th>Bước</th><th>Thưởng r</th><th>Critic đoán V</th><th>δ</th><th>Lợi thế A</th></tr></thead>
            <tbody>
              {gaeExample().map((x) => (
                <tr key={x.t}><td>{x.t}</td><td>{vn(x.r, 2)}</td><td>{vn(x.v, 2)}</td><td>{vn(x.d, 3)}</td><td>{vn(x.a, 3)}</td></tr>
              ))}
            </tbody>
          </table>
          <p className="note">Ví dụ tự tính: 3 bước tiến lên rồi rơi hố (r = −1 sau khi nhân 0,1). Lợi thế âm lan ngược về các bước trước, yếu dần theo γλ.</p>
        </li>
        <li>
          <h4>Cập nhật có "phanh"</h4>
          <Formula>ρ = π<sub>mới</sub>(a|s) / π<sub>cũ</sub>(a|s) &nbsp;&nbsp; L = min(ρ·A, kẹp(ρ, 0,8, 1,2)·A)</Formula>
          <p>Nút có lợi thế dương được tăng xác suất, âm thì giảm, nhưng tỉ lệ ρ bị kẹp trong 0,8–1,2 nên mỗi vòng chỉ đổi một chút. Đường dưới: mục tiêu theo ρ khi A &gt; 0 (phẳng sau 1,2: không thưởng thêm khi đổi quá tay).</p>
          <Chart pts={clipPts(1)} xMax={2} yMax={3} yLabel="Mục tiêu L theo ρ (A = +1, đã dịch lên 1,5 để dễ nhìn)" xLabel="ρ" />
          <Formula>Loss = L<sub>chính sách</sub> + 0,5 · (V − mục tiêu)² − 0,01 · entropy</Formula>
          <p>Value loss kéo critic đoán đúng hơn; entropy thưởng nhẹ cho việc chưa quá chắc chắn.</p>
        </li>
        <li>
          <h4>Adam chỉnh trọng số</h4>
          <p>4.096 mẫu chia nhóm 1.024, học 3 lượt → 12 lần tính đạo hàm mỗi vòng (≈ {vn(updates * 12)} lần cả buổi). Tốc độ học 0,00025 giảm dần về cuối; độ lớn đạo hàm bị giới hạn 0,5. Xong vòng, 4.096 mẫu bị bỏ, quay lại bước 1 với mạng mới.</p>
        </li>
      </ol>
      <h3>Mở màn dần (curriculum)</h3>
      <p>Bắt đầu chỉ với 3 màn Đồng cỏ. Khi mọi màn đang mở đạt ≥ 70% lượt qua (trong 30 lượt gần nhất), mở thêm màn kế. Màn hay hỏng được chọn chơi nhiều hơn.</p>
    </>
  );
}

function TrainCh({ story, journey }: { story: Story; journey: Journey | null }) {
  const tr = story.train;
  const minuteOf = (step: number) => {
    const p = tr?.progress.find(([, s]) => s >= step);
    return p ? p[0] : 0;
  };
  return (
    <>
      {tr && (
        <dl className="hw">
          <div><dt>Thời gian</dt><dd>120 phút</dd></div>
          <div><dt>Tổng số bước chơi</dt><dd>{vn(tr.total_steps)}</dd></div>
          <div><dt>Vòng cập nhật PPO</dt><dd>≈ {vn(Math.round(tr.total_steps / 4096))}</dd></div>
          <div><dt>Lần đầu qua 8/8 (chơi thật)</dt><dd>phút 62</dd></div>
        </dl>
      )}
      {journey && <Chart pts={journey.greedy} xMax={120} yMax={8} yLabel="Số màn qua được khi chơi thật (đo 10 phút/lần)" steps />}
      {tr && (
        <>
          <h3>Thời điểm mở từng màn</h3>
          <ol className="timeline">
            <li><span className="tl-time">phút 0</span><span className="tl-msg">1-1, 1-2, 1-3</span></li>
            {tr.unlocks.map(([s, id]) => (
              <li key={id}><span className="tl-time">phút {vn(minuteOf(s))}</span><span className="tl-msg">{id} (sau {vn(s)} bước)</span></li>
            ))}
          </ol>
        </>
      )}
      <h3>Kiểm tra cuối (10 điểm xuất phát lệch mỗi màn)</h3>
      <table className="dtable">
        <thead><tr><th>Màn</th><th>Qua</th><th>Đứng khựng dài nhất</th><th>Đổi hướng/40 bước</th><th>Số bước</th></tr></thead>
        <tbody>
          {story.eval.map((e) => (
            <tr key={e.level}><td>{e.level}</td><td>{e.passes}/{e.runs}</td><td>{e.max_stall}</td><td>{vn(e.flips_per_40, 2)}</td><td>{e.steps}</td></tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

function CnnTransformerCh() {
  const tokens = 12;
  return (
    <>
      <p className="lede">
        <strong>Project này dùng CNN, không dùng Transformer hay self-attention.</strong> Chương này giải thích hai cách "nhìn" khác nhau và vì sao CNN hợp với bài
        này. Hình attention bên dưới là <em>minh hoạ</em>, không phải số đo từ model.
      </p>
      <div className="two">
        <div>
          <h3>CNN: nhìn theo vùng nhỏ</h3>
          <svg viewBox="0 0 220 140" className="concept" role="img" aria-label="Bộ lọc 4×4 trượt trên lưới">
            {Array.from({ length: 8 * 12 }, (_, i) => (
              <rect key={i} x={10 + (i % 12) * 17} y={10 + Math.floor(i / 12) * 15} width={15} height={13} className="cell" />
            ))}
            <rect x={10 + 3 * 17 - 1} y={10 + 2 * 15 - 1} width={4 * 17} height={4 * 15} className="window" />
          </svg>
          <p>Một bộ lọc nhỏ trượt khắp lưới, dùng <em>cùng</em> trọng số ở mọi chỗ. Mép hố ở đâu cũng là mép hố. Ít trọng số, học nhanh, tính rẻ. Đó là "giả định sẵn" (inductive bias) đúng với game đi cảnh.</p>
        </div>
        <div>
          <h3>Self-attention: mọi mảnh nhìn mọi mảnh</h3>
          <svg viewBox="0 0 220 160" className="concept" role="img" aria-label="Ma trận attention minh hoạ">
            {Array.from({ length: tokens * tokens }, (_, i) => {
              const r = Math.floor(i / tokens), c = i % tokens;
              const w = Math.exp(-Math.abs(r - c) / 2) * 0.8 + (c === 9 ? 0.5 : 0);
              return <rect key={i} x={70 + c * 11} y={5 + r * 11} width={10} height={10} style={{ fillOpacity: Math.min(1, w) }} className="att" />;
            })}
            <text x={60} y={70} textAnchor="end" className="psub">mảnh hỏi</text>
            <text x={136} y={155} textAnchor="middle" className="psub">mảnh được nhìn</text>
          </svg>
          <p>Cắt lưới thành các mảnh (token). Mỗi mảnh tạo ra Query, Key, Value; độ "chú ý" = softmax(Q·Kᵀ/√d), rồi trộn các Value theo tỉ lệ đó. Một mảnh có thể nhìn ngay cái cờ ở xa, không cần nhiều lớp.</p>
        </div>
      </div>
      <table className="dtable">
        <thead><tr><th></th><th>CNN (đang dùng)</th><th>Transformer</th></tr></thead>
        <tbody>
          <tr><td>Cách nhìn</td><td>Vùng nhỏ, dần dần mở rộng</td><td>Mọi mảnh với mọi mảnh ngay từ lớp đầu</td></tr>
          <tr><td>Chi phí</td><td>Tỉ lệ với số ô</td><td>Tỉ lệ với (số mảnh)²</td></tr>
          <tr><td>Dữ liệu cần</td><td>Ít hơn (có giả định sẵn về không gian)</td><td>Nhiều hơn, phải tự học quan hệ không gian</td></tr>
          <tr><td>Trên CPU laptop, 2 giờ</td><td>Vừa sức</td><td>Chậm hơn nhiều lần với cùng dữ liệu</td></tr>
          <tr><td>Khi nào đáng dùng</td><td>Lưới/ảnh, quan hệ gần</td><td>Chuỗi dài, cần nhớ quá khứ, quan hệ xa (vd. nhớ công tắc đã bấm từ đầu màn)</td></tr>
        </tbody>
      </table>
      <h3>Còn "bộ nhớ" thì sao?</h3>
      <p>
        Project Mario gốc dùng LSTM để nhớ các khung hình trước. HopBot không cần: quan sát đã có sẵn tốc độ và vị trí trong ô, nên một khung hình là đủ biết đang
        bay lên hay rơi xuống. Mạng HopBot là "không trạng thái": cùng quan sát luôn ra cùng quyết định.
      </p>
    </>
  );
}

const GLOSSARY: [string, string][] = [
  ["Reinforcement learning (RL)", "Học bằng cách thử và nhận thưởng/phạt, không có đáp án mẫu."],
  ["Agent", "Bên ra quyết định: ở đây là mạng nơ-ron điều khiển HopBot."],
  ["Môi trường (env)", "Game + luật thưởng; nhận hành động, trả quan sát và phần thưởng."],
  ["Quan sát", "Thứ agent thấy: lưới 7×24×40 + 6 số."],
  ["Chính sách (policy)", "Cách chọn hành động từ quan sát: 7 xác suất (actor)."],
  ["Giá trị (value)", "Critic đoán tổng phần thưởng còn nhận được từ tình huống này."],
  ["Lợi thế (advantage)", "Thực tế tốt hơn bao nhiêu so với critic đoán."],
  ["GAE", "Cách tính lợi thế trộn nhiều bước, cân bằng độ chính xác và độ ổn định (λ)."],
  ["γ (gamma)", "Mức coi trọng tương lai: 0,99 = thưởng 100 bước nữa vẫn đáng ~37%."],
  ["Epoch / minibatch", "Số lượt học lại cùng dữ liệu (3) / cỡ nhóm mỗi lần tính đạo hàm (1.024)."],
  ["Entropy", "Độ \"phân vân\" của xác suất; giữ một chút để AI còn khám phá."],
  ["Greedy", "Luôn chọn hành động xác suất cao nhất: dùng khi chơi thật và kiểm tra."],
  ["Curriculum", "Mở màn dần từ dễ đến khó."],
  ["Tích chập (convolution)", "Bộ lọc nhỏ trượt trên lưới để tìm mẫu cục bộ."],
  ["ReLU", "Giữ số dương, đổi số âm thành 0."],
  ["Self-attention", "Mỗi phần tử tự quyết định nhìn phần tử nào khác bao nhiêu (không dùng ở đây)."],
];

function Glossary() {
  return (
    <dl className="glossary">
      {GLOSSARY.map(([k, v]) => (
        <div key={k}><dt>{k}</dt><dd>{v}</dd></div>
      ))}
    </dl>
  );
}

// ---------------------------------------------------------------- page
const CHAPTERS = [
  { id: "tong-quan", title: "Bức tranh lớn" },
  { id: "hanh-trinh", title: "Quá trình làm" },
  { id: "phan-cung", title: "Phần cứng & CPU" },
  { id: "game", title: "Game & dữ liệu" },
  { id: "nhin", title: "AI nhìn gì" },
  { id: "mang", title: "Bên trong mạng" },
  { id: "ppo", title: "PPO học thế nào" },
  { id: "train", title: "Buổi train 2 giờ" },
  { id: "cnn-transformer", title: "CNN và Transformer" },
  { id: "tu-dien", title: "Từ điển" },
];

export function DeepDive({ chapter }: { chapter: string }) {
  const [story, setStory] = useState<Story | null>(null);
  const [journey, setJourney] = useState<Journey | null>(null);
  const [all, setAll] = useState(false);
  useEffect(() => {
    fetch("static-data/story.json").then((r) => r.json()).then(setStory, () => setStory(null));
    fetchJourney().then(setJourney);
  }, []);
  const current = CHAPTERS.find((c) => c.id === chapter) ?? CHAPTERS[0];
  const body = (id: string): ReactNode => {
    if (!story && ["hanh-trinh", "phan-cung", "train", "mang", "ppo"].includes(id)) return <p className="note">Đang tải dữ liệu…</p>;
    switch (id) {
      case "tong-quan": return <Overview />;
      case "hanh-trinh": return <Journey1 story={story!} />;
      case "phan-cung": return <Hardware story={story!} />;
      case "game": return <GameCh />;
      case "nhin": return <SeeCh />;
      case "mang": return <NetCh params={story!.params} />;
      case "ppo": return <PpoCh total={story!.train?.total_steps ?? 11575296} />;
      case "train": return <TrainCh story={story!} journey={journey} />;
      case "cnn-transformer": return <CnnTransformerCh />;
      default: return <Glossary />;
    }
  };
  const shown = all ? CHAPTERS : [current];
  return (
    <div className="deep">
      <nav className="chapters" aria-label="Chương">
        {CHAPTERS.map((c, i) => (
          <a key={c.id} href={`#hieu-sau/${c.id}`} aria-current={!all && c.id === current.id ? "page" : undefined} onClick={() => setAll(false)}>
            <span className="ch-n">{i + 1}</span> {c.title}
          </a>
        ))}
        <button className="chip" aria-pressed={all} onClick={() => setAll(!all)}>
          Đọc liền một mạch
        </button>
      </nav>
      {shown.map((c) => (
        <section className="chapter" key={c.id} id={c.id}>
          <h2>{CHAPTERS.indexOf(c) + 1}. {c.title}</h2>
          {body(c.id)}
        </section>
      ))}
      <p className="note">Các bản đồ chơi có sẵn: {LEVEL_IDS.join(", ")}.</p>
    </div>
  );
}
