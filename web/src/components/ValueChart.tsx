const W = 300;
const H = 64;

/** Critic's value estimate over the last steps. */
export function ValueChart({ values }: { values: number[] }) {
  const lo = Math.min(0, ...values);
  const hi = Math.max(1, ...values);
  const pts = values
    .map((v, i) => `${((i / Math.max(values.length - 1, 1)) * W).toFixed(1)},${(H - ((v - lo) / (hi - lo)) * H).toFixed(1)}`)
    .join(" ");
  const current = values.at(-1);
  return (
    <figure className="value">
      <figcaption>
        Critic đánh giá tình huống: <strong>{current === undefined ? "–" : current.toFixed(2)}</strong>
      </figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
        <line x1="0" x2={W} y1={H - ((0 - lo) / (hi - lo)) * H} y2={H - ((0 - lo) / (hi - lo)) * H} className="zero" />
        {values.length > 1 && <polyline points={pts} />}
      </svg>
    </figure>
  );
}
