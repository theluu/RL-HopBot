/** The training loop as a diagram: play -> see -> decide -> remember -> learn -> play better. */
const BOX = { w: 150, h: 64 };

function Box({ x, y, title, sub, accent }: { x: number; y: number; title: string; sub: string; accent?: boolean }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect width={BOX.w} height={BOX.h} rx={10} className={accent ? "pbox accent" : "pbox"} />
      <text x={BOX.w / 2} y={27} className="ptitle" textAnchor="middle">{title}</text>
      <text x={BOX.w / 2} y={47} className="psub" textAnchor="middle">{sub}</text>
    </g>
  );
}

export function Pipeline() {
  return (
    <figure className="pipeline">
      <svg viewBox="-12 -34 792 364" role="img" aria-label="Sơ đồ vòng lặp train: game, quan sát, mạng nơ-ron, hành động, bộ nhớ, PPO cập nhật">
        <defs>
          <marker id="arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M0,0 L10,5 L0,10 z" className="parrow" />
          </marker>
        </defs>
        <Box x={10} y={30} title="16 game HopBot" sub="chạy song song" />
        <Box x={210} y={30} title="Lưới 24×40 ô" sub="+ tốc độ, thời gian" />
        <Box x={410} y={30} title="Mạng nơ-ron" sub="CNN nhỏ" accent />
        <Box x={610} y={30} title="7 hành động" sub="chọn theo xác suất" />
        <Box x={10} y={200} title="Thưởng / phạt" sub="tiến tới cờ hay chết" />
        <Box x={210} y={200} title="Bộ nhớ" sub="256 bước × 16 game" />
        <Box x={410} y={200} title="PPO cập nhật" sub="3 lượt, từng chút một" accent />
        <Box x={610} y={200} title="Mở màn mới" sub="khi qua ≥ 70% lượt" />
        <path d="M160 62 H206" className="pline" markerEnd="url(#arr)" />
        <path d="M360 62 H406" className="pline" markerEnd="url(#arr)" />
        <path d="M560 62 H606" className="pline" markerEnd="url(#arr)" />
        <path d="M685 30 C685 -12 85 -12 85 26" className="pline loop" markerEnd="url(#arr)" />
        <text x={385} y={-16} className="plabel" textAnchor="middle">bấm nút, game chạy 4 khung hình</text>
        <path d="M85 94 V196" className="pline" markerEnd="url(#arr)" />
        <path d="M160 232 H206" className="pline" markerEnd="url(#arr)" />
        <path d="M360 232 H406" className="pline" markerEnd="url(#arr)" />
        <path d="M485 196 V98" className="pline" markerEnd="url(#arr)" />
        <text x={493} y={178} className="plabel">trọng số mới</text>
        <path d="M560 232 H606" className="pline" markerEnd="url(#arr)" />
        <path d="M685 266 C685 306 -4 306 -4 230 V62 H6" className="pline loop" markerEnd="url(#arr)" />
        <text x={385} y={318} className="plabel" textAnchor="middle">chọn màn để luyện (màn còn hay hỏng được chơi nhiều hơn)</text>
      </svg>
      <figcaption>
        Vòng lặp train lặp lại khoảng 2.800 lần trong 2 giờ: chơi, ghi nhớ, rút kinh nghiệm, rồi chơi lại giỏi hơn.
      </figcaption>
    </figure>
  );
}
